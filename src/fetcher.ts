import { addDebugLog } from './debugLog';
import { parseJsonFeedListing, parseJsonThreadResponse, parseMoreChildrenJson } from './jsonParser';
import {
  findFeedPartialUrls,
  parseCommentsFromDocument,
  parseHtml,
  parsePostsFromDocument,
  parseThreadFromDocument,
} from './parser';
import type { CommentNode, CommentSort, FeedPage, FeedSort, MoreCommentsStub, Post, ThreadData } from './types';

const THREAD_CACHE_TTL_MS = 5 * 60 * 1000;
const THREAD_CACHE_MAX = 48;
const threadMemoryCache = new Map<string, { data: ThreadData; fetchedAt: number }>();
const inflightThreadRequests = new Map<string, Promise<ThreadData>>();

function threadCacheKey(postId: string, sort: CommentSort): string {
  return `${postId}::${sort}`;
}

export function getCachedThreadMemory(postId: string, sort: CommentSort): ThreadData | null {
  const entry = threadMemoryCache.get(threadCacheKey(postId, sort));
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > THREAD_CACHE_TTL_MS) {
    threadMemoryCache.delete(threadCacheKey(postId, sort));
    return null;
  }
  return entry.data;
}

function putCachedThreadMemory(postId: string, sort: CommentSort, data: ThreadData): void {
  const key = threadCacheKey(postId, sort);
  if (threadMemoryCache.size >= THREAD_CACHE_MAX && !threadMemoryCache.has(key)) {
    const oldestKey = threadMemoryCache.keys().next().value;
    if (oldestKey) threadMemoryCache.delete(oldestKey);
  }
  threadMemoryCache.set(key, { data, fetchedAt: Date.now() });
}

export class FetchError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
  }
}

export type FeedTarget =
  | { kind: 'home' }
  | { kind: 'all_followed'; subreddits: string[] }
  | { kind: 'subreddit'; subreddit: string };

function getTargetPrefix(target: FeedTarget): string {
  if (target.kind === 'home') return '';
  if (target.kind === 'subreddit') return `/r/${target.subreddit}`;
  return target.subreddits.length > 0 ? `/r/${target.subreddits.join('+')}` : '/r/popular';
}

export function buildFeedUrl(target: FeedTarget, sort: FeedSort): string {
  const prefix = getTargetPrefix(target);
  switch (sort) {
    case 'best':
      return target.kind === 'home' ? '/best/' : `${prefix}/hot/`;
    case 'new':
      return `${prefix}/new/`;
    case 'rising':
      return `${prefix}/rising/`;
    case 'top_day':
      return `${prefix}/top/?t=day`;
    case 'top_week':
      return `${prefix}/top/?t=week`;
    case 'top_month':
      return `${prefix}/top/?t=month`;
    case 'top_year':
      return `${prefix}/top/?t=year`;
    case 'top_all':
      return `${prefix}/top/?t=all`;
    case 'hot':
    default:
      return `${prefix}/hot/`;
  }
}

export function buildJsonFeedUrl(target: FeedTarget, sort: FeedSort, after?: string): string {
  const prefix = getTargetPrefix(target);
  let path: string;
  const params = new URLSearchParams({ raw_json: '1', limit: '25', sr_detail: '1' });

  switch (sort) {
    case 'best':
      path = target.kind === 'home' ? '/best.json' : `${prefix}/hot.json`;
      break;
    case 'new':
      path = `${prefix}/new.json`;
      break;
    case 'rising':
      path = `${prefix}/rising.json`;
      break;
    case 'top_day':
      path = `${prefix}/top.json`;
      params.set('t', 'day');
      break;
    case 'top_week':
      path = `${prefix}/top.json`;
      params.set('t', 'week');
      break;
    case 'top_month':
      path = `${prefix}/top.json`;
      params.set('t', 'month');
      break;
    case 'top_year':
      path = `${prefix}/top.json`;
      params.set('t', 'year');
      break;
    case 'top_all':
      path = `${prefix}/top.json`;
      params.set('t', 'all');
      break;
    case 'hot':
    default:
      path = `${prefix}/hot.json`;
      break;
  }

  if (after) params.set('after', after);
  return `${path}?${params.toString()}`;
}

export function buildSearchJsonUrl(
  query: string,
  subreddit?: string,
  after?: string
): string {
  const params = new URLSearchParams({
    q: query.trim(),
    raw_json: '1',
    limit: '25',
    sr_detail: '1',
    sort: 'relevance',
  });
  if (subreddit) {
    params.set('restrict_sr', '1');
  }
  if (after) params.set('after', after);
  const prefix = subreddit ? `/r/${encodeURIComponent(subreddit)}` : '';
  return `${prefix}/search.json?${params.toString()}`;
}

export function buildThreadCommentsUrl(post: Post, sort: CommentSort): string {
  const base = post.permalink.startsWith('/') ? post.permalink : `/${post.permalink}`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}sort=${encodeURIComponent(sort)}`;
}

let jsonRateLimitUntil = 0;
let jsonForbiddenUntil = 0;

export function isJsonRateLimited(): boolean {
  return Date.now() < jsonRateLimitUntil;
}

function isJsonForbidden(): boolean {
  return Date.now() < jsonForbiddenUntil;
}

function buildJsonThreadUrl(post: Post, sort: CommentSort): string {
  const withoutQuery = post.permalink.split(/[?#]/)[0] || post.permalink;
  const clean = (withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`).replace(/\/+$/, '');
  return `${clean}.json?raw_json=1&limit=500&depth=10&sort=${encodeURIComponent(sort)}`;
}

function toAbsoluteUrl(url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${window.location.origin}${url.startsWith('/') ? url : `/${url}`}`;
}

async function fetchJsonSafe(
  url: string,
  signal?: AbortSignal
): Promise<{ ok: boolean; status: number; data?: unknown; contentType?: string }> {
  try {
    const res = await fetch(toAbsoluteUrl(url), {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json, text/plain, */*' },
      signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after')) || 30;
      jsonRateLimitUntil = Date.now() + Math.min(120, Math.max(15, retrySec)) * 1000;
      return { ok: false, status: 429, contentType };
    }
    if (!res.ok) return { ok: false, status: res.status, contentType };
    const text = await res.text();
    if (!text.trim().startsWith('{') && !text.trim().startsWith('[')) {
      return { ok: false, status: res.status, contentType };
    }
    return { ok: true, status: res.status, data: JSON.parse(text), contentType };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { ok: false, status: 0 };
  }
}

async function fetchHtmlDocument(
  url: string,
  signal?: AbortSignal
): Promise<{ doc: Document; status: number; byteLength: number }> {
  const res = await fetch(toAbsoluteUrl(url), {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    signal,
  });

  if (res.status === 429) {
    const retryAfter = res.headers.get('retry-after');
    throw new FetchError(
      retryAfter
        ? `Reddit rate-limited requests. Try again in ${retryAfter}s.`
        : 'Reddit rate-limited requests. Please wait a moment.',
      429
    );
  }

  if (!res.ok) {
    throw new FetchError(`Reddit returned HTTP ${res.status}`, res.status);
  }

  const html = await res.text();
  return { doc: parseHtml(html), status: res.status, byteLength: html.length };
}

export async function fetchFeedPage(
  target: FeedTarget,
  sort: FeedSort,
  nextPageUrl?: string | null,
  signal?: AbortSignal
): Promise<FeedPage> {
  const diagnostics: string[] = [];

  // Tier 1: Same-origin Reddit JSON with Safari session cookies
  const isNextJson = Boolean(nextPageUrl && nextPageUrl.includes('.json'));
  if (!nextPageUrl || isNextJson) {
    const jsonUrl = isNextJson ? nextPageUrl! : buildJsonFeedUrl(target, sort);
    const jsonRes = await fetchJsonSafe(jsonUrl, signal);
    if (jsonRes.ok && jsonRes.data) {
      const parsed = parseJsonFeedListing(jsonRes.data, (after) =>
        buildJsonFeedUrl(target, sort, after)
      );
      if (parsed && parsed.posts.length > 0) {
        return parsed;
      }
      diagnostics.push(`JSON:${jsonRes.status}(0 posts)`);
    } else {
      diagnostics.push(`JSON:${jsonRes.status || 'err'}`);
    }
  }

  // Tier 2: Shreddit SSR HTML + automatic <faceplate-partial> following
  const baseHtmlUrl = buildFeedUrl(target, sort);
  const htmlUrl = nextPageUrl && !isNextJson ? nextPageUrl : baseHtmlUrl;
  const { doc, status, byteLength } = await fetchHtmlDocument(htmlUrl, signal);
  let page = parsePostsFromDocument(doc);

  if (page.posts.length === 0) {
    const partialUrls = findFeedPartialUrls(doc);
    diagnostics.push(`HTML:${status}(${Math.round(byteLength / 1024)}KB,0 posts,${partialUrls.length} partials)`);

    for (const partialUrl of partialUrls.slice(0, 2)) {
      try {
        const partialRes = await fetchHtmlDocument(partialUrl, signal);
        const partialPage = parsePostsFromDocument(partialRes.doc);
        if (partialPage.posts.length > 0) {
          page = partialPage;
          break;
        }
        diagnostics.push(`Partial:${partialRes.status}(0 posts)`);
      } catch (err) {
        if (signal?.aborted) throw err;
        diagnostics.push('Partial:err');
      }
    }
  }

  // Tier 3: Live DOM bootstrap if this is the initial load and Reddit already hydrated posts on the page
  if (page.posts.length === 0 && !nextPageUrl && typeof document !== 'undefined') {
    const livePage = parsePostsFromDocument(document);
    if (livePage.posts.length > 0) {
      page = livePage;
    }
  }

  // Fallback pagination cursor if HTML didn't include a partial link
  if (!page.nextPageUrl && page.posts.length > 0) {
    const lastId = page.posts[page.posts.length - 1].id;
    if (lastId && lastId.startsWith('t3_')) {
      const sep = baseHtmlUrl.includes('?') ? '&' : '?';
      page.nextPageUrl = `${baseHtmlUrl}${sep}after=${encodeURIComponent(lastId)}`;
    }
  }

  if (page.posts.length === 0 && diagnostics.length > 0) {
    page.diagnostic = diagnostics.join(' | ');
  }

  return page;
}

export async function searchPosts(
  query: string,
  subreddit?: string,
  nextPageUrl?: string | null,
  signal?: AbortSignal
): Promise<FeedPage> {
  const url = nextPageUrl || buildSearchJsonUrl(query, subreddit);
  const res = await fetchJsonSafe(url, signal);
  if (res.ok && res.data) {
    const parsed = parseJsonFeedListing(res.data, (after) =>
      buildSearchJsonUrl(query, subreddit, after)
    );
    if (parsed) return parsed;
  }
  return {
    posts: [],
    nextPageUrl: null,
    diagnostic: `Search:${res.status || 'err'}`,
  };
}

async function fetchShredditCommentsPartial(
  post: Post,
  sort: CommentSort,
  signal?: AbortSignal
): Promise<ThreadData | null> {
  const match = post.permalink.match(/^\/r\/([^/]+)\/comments\/([A-Za-z0-9]+)/i);
  if (!match) return null;
  const [, sub, postId] = match;
  try {
    const partialUrl = `/svc/shreddit/comments/r/${encodeURIComponent(sub)}/t3_${encodeURIComponent(postId)}?sort=${encodeURIComponent(sort)}`;
    const res = await fetch(toAbsoluteUrl(partialUrl), {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'text/vnd.reddit.partial+html, text/html;q=0.9',
      },
      signal,
    });
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after')) || 30;
      jsonRateLimitUntil = Date.now() + Math.min(120, Math.max(15, retrySec)) * 1000;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    const partialDoc = parseHtml(html);
    const partialComments = parseCommentsFromDocument(
      partialDoc,
      post.author,
      post.permalink,
      post.id
    );
    addDebugLog(
      'thread:partial',
      `status=${res.status} top=${partialComments.comments.length} topMore=${partialComments.topLevelMoreStubs.length}`
    );
    return {
      post,
      comments: partialComments.comments,
      topLevelMoreStubs: partialComments.topLevelMoreStubs,
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  }
}

async function fetchThreadUncached(
  post: Post,
  sort: CommentSort,
  signal?: AbortSignal
): Promise<ThreadData> {
  const needsPostMeta = post.title === 'Loading post…';

  // Tier 1: Same-origin Reddit JSON thread + full nested comment tree (up to 500 + more stubs)
  if (!isJsonRateLimited() && !isJsonForbidden()) {
    const jsonUrl = buildJsonThreadUrl(post, sort);
    const jsonRes = await fetchJsonSafe(jsonUrl, signal);
    addDebugLog('thread:json', `status=${jsonRes.status} ok=${jsonRes.ok} url=${jsonUrl}`);
    if (jsonRes.status === 403) {
      jsonForbiddenUntil = Date.now() + 5 * 60 * 1000;
    }
    if (jsonRes.ok && jsonRes.data) {
      const parsedJson = parseJsonThreadResponse(jsonRes.data, post, sort);
      if (
        parsedJson &&
        (parsedJson.comments.length > 0 ||
          (parsedJson.post?.commentCount ?? post.commentCount ?? 1) === 0 ||
          Boolean(parsedJson.post && needsPostMeta))
      ) {
        addDebugLog(
          'thread:json-ok',
          `top=${parsedJson.comments.length} topMore=${parsedJson.topLevelMoreStubs.length}`
        );
        putCachedThreadMemory(post.id, sort, parsedJson);
        return parsedJson;
      }
    }
  }

  // Tier 2a: Lightweight Shreddit comments partial (1 fast round-trip when .json is 403 on iPhone)
  if (!needsPostMeta) {
    const partial = await fetchShredditCommentsPartial(post, sort, signal);
    if (partial && (partial.comments.length > 0 || (post.commentCount ?? 1) === 0)) {
      putCachedThreadMemory(post.id, sort, partial);
      return partial;
    }
  }

  // Tier 2b: Full Shreddit HTML thread page (used for deep links needing post metadata or empty partials)
  const url = buildThreadCommentsUrl(post, sort);
  const { doc, status: htmlStatus } = await fetchHtmlDocument(url, signal);
  const parsed = parseThreadFromDocument(doc, post);
  addDebugLog(
    'thread:html',
    `status=${htmlStatus} top=${parsed.comments.length} topMore=${parsed.topLevelMoreStubs.length}`
  );

  if (parsed.comments.length === 0 && (parsed.post?.commentCount ?? post.commentCount ?? 1) > 0) {
    const partial = await fetchShredditCommentsPartial(parsed.post ?? post, sort, signal);
    if (partial) {
      const merged: ThreadData = {
        post: parsed.post ?? post,
        comments: partial.comments,
        topLevelMoreStubs: partial.topLevelMoreStubs,
      };
      if (merged.comments.length > 0) {
        putCachedThreadMemory(post.id, sort, merged);
      }
      return merged;
    }
  }

  if (parsed.comments.length > 0 || (parsed.post?.commentCount ?? post.commentCount ?? 1) === 0) {
    putCachedThreadMemory(post.id, sort, parsed);
  }
  return parsed;
}

export async function fetchThread(
  post: Post,
  sort: CommentSort = 'best',
  signal?: AbortSignal
): Promise<ThreadData> {
  const cached = getCachedThreadMemory(post.id, sort);
  if (cached) return cached;

  const key = threadCacheKey(post.id, sort);
  const existing = inflightThreadRequests.get(key);
  if (existing) {
    return existing;
  }

  const promise = fetchThreadUncached(post, sort, signal).finally(() => {
    if (inflightThreadRequests.get(key) === promise) {
      inflightThreadRequests.delete(key);
    }
  });
  inflightThreadRequests.set(key, promise);
  return promise;
}

const PREFETCH_QUEUE_MAX = 4;
const PREFETCH_GAP_MS = 320;
const prefetchQueue: Array<{ post: Post; sort: CommentSort }> = [];
let prefetchRunning = false;

function runPrefetchQueue(): void {
  if (prefetchRunning) return;
  const next = prefetchQueue.shift();
  if (!next) return;

  if (isJsonRateLimited()) {
    prefetchQueue.length = 0;
    return;
  }

  const { post, sort } = next;
  const key = threadCacheKey(post.id, sort);
  if (getCachedThreadMemory(post.id, sort) || inflightThreadRequests.has(key)) {
    runPrefetchQueue();
    return;
  }

  prefetchRunning = true;
  const promise = fetchThreadUncached(post, sort)
    .catch(() => ({ post, comments: [], topLevelMoreStubs: [] }))
    .finally(() => {
      if (inflightThreadRequests.get(key) === promise) {
        inflightThreadRequests.delete(key);
      }
      window.setTimeout(() => {
        prefetchRunning = false;
        runPrefetchQueue();
      }, PREFETCH_GAP_MS);
    });
  inflightThreadRequests.set(key, promise);
}

/**
 * Queue a post's thread comments for polite background prefetching (1 in-flight at a time,
 * newest-first, max 4 queued) so tapping a visible post opens comments instantaneously.
 */
export function prefetchThread(post: Post, sort: CommentSort = 'best'): void {
  if (isJsonRateLimited()) return;
  if (post.commentCount === 0) return;
  const key = threadCacheKey(post.id, sort);
  if (getCachedThreadMemory(post.id, sort) || inflightThreadRequests.has(key)) return;

  const existingIdx = prefetchQueue.findIndex(
    (item) => item.post.id === post.id && item.sort === sort
  );
  if (existingIdx !== -1) {
    prefetchQueue.splice(existingIdx, 1);
  }
  // Put newest visible posts at the front and drop stale scrolled-past items
  prefetchQueue.unshift({ post, sort });
  if (prefetchQueue.length > PREFETCH_QUEUE_MAX) {
    prefetchQueue.length = PREFETCH_QUEUE_MAX;
  }
  runPrefetchQueue();
}

/**
 * Immediately start prefetching a post's comments (used on pointerdown/touchstart
 * for a free ~100ms head start before the click event fires).
 */
export function prefetchThreadNow(post: Post, sort: CommentSort = 'best'): void {
  if (isJsonRateLimited()) return;
  if (post.commentCount === 0) return;
  const key = threadCacheKey(post.id, sort);
  if (getCachedThreadMemory(post.id, sort) || inflightThreadRequests.has(key)) return;

  const promise = fetchThreadUncached(post, sort)
    .catch(() => ({ post, comments: [], topLevelMoreStubs: [] }))
    .finally(() => {
      if (inflightThreadRequests.get(key) === promise) {
        inflightThreadRequests.delete(key);
      }
    });
  inflightThreadRequests.set(key, promise);
}

function rebaseCommentDepths(nodes: CommentNode[], baseDepth: number): CommentNode[] {
  return nodes.map((node) => ({
    ...node,
    depth: baseDepth,
    children: rebaseCommentDepths(node.children, baseDepth + 1),
    moreStubs: node.moreStubs.map((s) => ({ ...s, depth: baseDepth + 1 })),
  }));
}

function findCommentById(nodes: CommentNode[], targetId: string): CommentNode | null {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    const found = findCommentById(node.children, targetId);
    if (found) return found;
  }
  return null;
}

export function buildCommentSubtreeJsonUrl(
  postPermalink: string | undefined,
  linkId: string | undefined,
  commentId: string,
  sort: CommentSort
): string | null {
  const withoutQuery = (postPermalink || '').split(/[?#]/)[0] || '';
  const normalized = (withoutQuery.startsWith('/') ? withoutQuery : withoutQuery ? `/${withoutQuery}` : '').replace(
    /\/+$/,
    ''
  );
  const shortCommentId = commentId.replace(/^t1_/i, '');
  // If permalink already has /r/sub/comments/postId/slug, append commentId directly (avoids 301 redirect)
  const fullMatch = normalized.match(/^\/r\/([^/]+)\/comments\/([A-Za-z0-9]+)\/([^/]+)/i);
  if (fullMatch) {
    const [, sub, postShortId, slug] = fullMatch;
    return `/r/${encodeURIComponent(sub)}/comments/${encodeURIComponent(postShortId)}/${encodeURIComponent(slug)}/${encodeURIComponent(shortCommentId)}.json?raw_json=1&limit=500&depth=10&sort=${encodeURIComponent(sort)}`;
  }
  const postShortId =
    normalized.match(/\/comments\/([A-Za-z0-9]+)/i)?.[1] ||
    (linkId ? linkId.replace(/^t3_/i, '') : '');
  if (!postShortId) return null;
  const sub = normalized.match(/^\/r\/([^/]+)/i)?.[1];
  const prefix = sub
    ? `/r/${encodeURIComponent(sub)}/comments/${encodeURIComponent(postShortId)}`
    : `/comments/${encodeURIComponent(postShortId)}`;
  return `${prefix}/_/${encodeURIComponent(shortCommentId)}.json?raw_json=1&limit=500&depth=10&sort=${encodeURIComponent(sort)}`;
}

async function fetchCommentSubtreeById(
  postPermalink: string | undefined,
  linkId: string | undefined,
  commentId: string,
  sort: CommentSort,
  signal?: AbortSignal
): Promise<{ thread: ThreadData | null; status: number }> {
  const url = buildCommentSubtreeJsonUrl(postPermalink, linkId, commentId, sort);
  if (!url) return { thread: null, status: 0 };
  const res = await fetchJsonSafe(url, signal);
  addDebugLog('more:subtree', `status=${res.status} ok=${res.ok} cid=${commentId}`);
  if (!res.ok || !res.data) return { thread: null, status: res.status };
  return { thread: parseJsonThreadResponse(res.data, undefined, sort), status: res.status };
}

async function fetchMoreChildrenApi(
  linkId: string,
  batch: string[],
  sort: CommentSort,
  signal?: AbortSignal
): Promise<{ ok: boolean; status: number; data?: unknown }> {
  const params = new URLSearchParams({
    api_type: 'json',
    raw_json: '1',
    limit_children: 'false',
    link_id: linkId,
    children: batch.join(','),
    sort,
  });
  const getRes = await fetchJsonSafe(`/api/morechildren.json?${params.toString()}`, signal);
  addDebugLog('more:api-get', `status=${getRes.status} ok=${getRes.ok} n=${batch.length}`);
  if (getRes.ok && getRes.data) return { ok: true, status: getRes.status, data: getRes.data };

  // Some Reddit sessions reject GET /api/morechildren.json with 403/405; retry via POST
  if (getRes.status === 403 || getRes.status === 405 || getRes.status === 400) {
    try {
      const res = await fetch(toAbsoluteUrl('/api/morechildren.json'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json, text/plain, */*',
        },
        body: params.toString(),
        signal,
      });
      addDebugLog('more:api-post', `status=${res.status} ok=${res.ok}`);
      if (res.ok) {
        const text = await res.text();
        if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
          return { ok: true, status: res.status, data: JSON.parse(text) };
        }
      }
      return { ok: false, status: res.status };
    } catch {
      return { ok: false, status: 0 };
    }
  }
  return { ok: false, status: getRes.status };
}

export async function fetchMoreComments(
  stub: MoreCommentsStub,
  opAuthor?: string,
  signal?: AbortSignal,
  allowDirectFallback = true
): Promise<{ comments: CommentNode[]; moreStubs: MoreCommentsStub[]; errorNote?: string }> {
  const sort = stub.sort || 'best';
  const trace: string[] = [];
  addDebugLog(
    'more:start',
    `src=${stub.src.slice(0, 60)} parent=${stub.parentId || 'root'} cids=${stub.childrenIds?.length ?? 'none'} depth=${stub.depth} method=${stub.method || 'GET'} cursor=${stub.cursor ? 'yes' : 'no'}`
  );

  // Case A: "Continue this thread →" stub at deep nesting (childrenIds is EMPTY, parentId is set)
  if (
    stub.src === '/api/morechildren.json' &&
    (!stub.childrenIds || stub.childrenIds.length === 0) &&
    stub.parentId
  ) {
    if (allowDirectFallback && !isJsonRateLimited()) {
      const { thread: subtree, status } = await fetchCommentSubtreeById(
        stub.postPermalink,
        stub.linkId,
        stub.parentId,
        sort,
        signal
      );
      trace.push(`continue:${status}`);
      if (subtree && subtree.comments.length > 0) {
        const parentNode = findCommentById(subtree.comments, stub.parentId) ?? subtree.comments[0];
        const children = rebaseCommentDepths(parentNode.children, stub.depth);
        const nextStubs = parentNode.moreStubs.filter(
          (s) => s.id !== stub.id && !(s.parentId === stub.parentId && (!s.childrenIds || s.childrenIds.length === 0))
        );
        return { comments: children, moreStubs: nextStubs };
      }
      return {
        comments: [],
        moreStubs: [],
        errorNote: isJsonRateLimited()
          ? 'Reddit rate-limited (429) — try again shortly'
          : `No deeper replies returned (${trace.join(', ')})`,
      };
    }
    return { comments: [], moreStubs: [] };
  }

  // Case B: Reddit JSON more-children stub with explicit missing childrenIds
  if (stub.childrenIds && stub.childrenIds.length > 0) {
    // Tier 1: Try /api/morechildren.json with a 50-ID batch (1 single HTTP request)
    if (stub.linkId && !isJsonRateLimited()) {
      const batch = stub.childrenIds.slice(0, 50);
      const remainingIds = stub.childrenIds.slice(50);
      const res = await fetchMoreChildrenApi(stub.linkId, batch, sort, signal);
      trace.push(`api:${res.status}`);
      if (res.ok && res.data) {
        const parsed = parseMoreChildrenJson(
          res.data,
          stub.depth,
          opAuthor,
          stub.linkId,
          sort,
          stub.postPermalink
        );
        addDebugLog('more:api-parsed', `comments=${parsed.comments.length} stubs=${parsed.moreStubs.length}`);
        if (parsed.comments.length > 0) {
          const moreStubs = [...parsed.moreStubs];
          if (remainingIds.length > 0) {
            moreStubs.unshift({
              id: `${stub.id}_rem_${remainingIds[0]}`,
              src: '/api/morechildren.json',
              label: `Load ${remainingIds.length} more ${remainingIds.length === 1 ? 'comment' : 'comments'}`,
              depth: stub.depth,
              parentId: stub.parentId,
              linkId: stub.linkId,
              postPermalink: stub.postPermalink,
              childrenIds: remainingIds,
              sort,
            });
          }
          return { comments: parsed.comments, moreStubs };
        }
      }
    }

    // Tier 2 (Manual click fallback): Fetch up to 8 missing child IDs directly via canonical permalink JSON
    if (allowDirectFallback && (stub.postPermalink || stub.linkId) && !isJsonRateLimited()) {
      const directBatch = stub.childrenIds.slice(0, 8);
      const remainingIds = stub.childrenIds.slice(8);
      const comments: CommentNode[] = [];
      const moreStubs: MoreCommentsStub[] = [];
      let lastStatus = 0;
      for (const cid of directBatch) {
        if (signal?.aborted || isJsonRateLimited()) break;
        const { thread: subtree, status } = await fetchCommentSubtreeById(
          stub.postPermalink,
          stub.linkId,
          cid,
          sort,
          signal
        );
        lastStatus = status;
        if (!subtree) continue;
        const targetId = cid.startsWith('t1_') ? cid : `t1_${cid}`;
        const exactNode = findCommentById(subtree.comments, targetId);
        if (exactNode) {
          comments.push(...rebaseCommentDepths([exactNode], stub.depth));
        } else if (subtree.comments.length > 0) {
          comments.push(...rebaseCommentDepths(subtree.comments, stub.depth));
        }
      }
      trace.push(`sub:${lastStatus}(${comments.length})`);
      if (remainingIds.length > 0) {
        moreStubs.unshift({
          id: `${stub.id}_rem_${remainingIds[0]}`,
          src: '/api/morechildren.json',
          label: `Load ${remainingIds.length} more ${remainingIds.length === 1 ? 'comment' : 'comments'}`,
          depth: stub.depth,
          parentId: stub.parentId,
          linkId: stub.linkId,
          postPermalink: stub.postPermalink,
          childrenIds: remainingIds,
          sort,
        });
      }
      if (comments.length > 0) {
        return { comments, moreStubs };
      }
    }

    return {
      comments: [],
      moreStubs: [],
      errorNote: isJsonRateLimited()
        ? `Reddit rate-limited (429) [${trace.join(', ')}]`
        : `Could not load replies [${trace.join(', ')}]`,
    };
  }

  if (stub.src === '/api/morechildren.json') {
    return { comments: [], moreStubs: [] };
  }

  // Tier 3: Shreddit HTML partial (/svc/shreddit/more-comments/...)
  // Shreddit requires POST with form-encoded `cursor=<value>` when a cursor or method="post" is present.
  try {
    const usePost = stub.method === 'POST' || Boolean(stub.cursor);
    const headers: Record<string, string> = {
      Accept: 'text/vnd.reddit.partial+html, text/html;q=0.9',
    };
    const init: RequestInit = {
      method: usePost ? 'POST' : 'GET',
      credentials: 'include',
      headers,
      signal,
    };
    if (usePost) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      init.body = stub.cursor ? new URLSearchParams({ cursor: stub.cursor }).toString() : '';
    }

    const res = await fetch(toAbsoluteUrl(stub.src), init);
    const html = await res.text().catch(() => '');
    const snippet = html.slice(0, 120).replace(/\s+/g, ' ');
    addDebugLog(
      'more:partial',
      `status=${res.status} bytes=${html.length} method=${usePost ? 'POST' : 'GET'} src=${stub.src.slice(0, 60)}`
    );
    trace.push(`partial:${res.status}(${html.length}B)`);
    if (res.ok && html) {
      const doc = parseHtml(html);
      const { comments, topLevelMoreStubs } = parseCommentsFromDocument(
        doc,
        opAuthor,
        stub.postPermalink,
        stub.linkId
      );
      addDebugLog(
        'more:partial-parsed',
        `comments=${comments.length} stubs=${topLevelMoreStubs.length}${comments.length === 0 ? ` head=${snippet}` : ''}`
      );
      if (comments.length > 0) {
        const continuationStubs = topLevelMoreStubs.map((s) => ({
          ...s,
          parentId: s.parentId ?? stub.parentId,
          depth: s.parentId ? s.depth : stub.depth,
        }));
        return {
          comments: rebaseCommentDepths(comments, stub.depth),
          moreStubs: continuationStubs,
        };
      }
    } else if (!res.ok) {
      addDebugLog('more:partial-err', `status=${res.status} head=${snippet}`);
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    trace.push('partial:err');
  }

  // Fallback for Shreddit HTML stubs if the partial returned empty: try parent JSON subtree
  if (allowDirectFallback && stub.parentId && (stub.postPermalink || stub.linkId) && !isJsonRateLimited()) {
    const { thread: subtree, status } = await fetchCommentSubtreeById(
      stub.postPermalink,
      stub.linkId,
      stub.parentId,
      sort,
      signal
    );
    trace.push(`jsonfb:${status}`);
    if (subtree && subtree.comments.length > 0) {
      const parentNode = findCommentById(subtree.comments, stub.parentId) ?? subtree.comments[0];
      const children = rebaseCommentDepths(parentNode.children, stub.depth);
      if (children.length > 0) {
        return { comments: children, moreStubs: parentNode.moreStubs };
      }
    }
  }

  return {
    comments: [],
    moreStubs: [],
    errorNote: isJsonRateLimited()
      ? `Reddit rate-limited (429) [${trace.join(', ')}]`
      : `Could not load more replies [${trace.join(', ')}]`,
  };
}

/**
 * Fetch the logged-in Safari user's subscribed subreddits directly from Reddit
 * (same-origin JSON with HTML fallback; no API key required).
 */
export async function fetchSubscribedSubreddits(signal?: AbortSignal): Promise<string[]> {
  const subs: string[] = [];
  const seen = new Set<string>();

  const addSub = (raw?: string | null) => {
    if (!raw) return;
    const name = raw.trim().replace(/^\/?r\//i, '').replace(/\/+$/, '');
    if (!name || !/^[A-Za-z0-9_]{2,21}$/.test(name)) return;
    if (name.toLowerCase().startsWith('u_')) return; // skip user profile follows
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      subs.push(name);
    }
  };

  // Tier 1: Same-origin JSON /subreddits/mine/subscriber.json (paginated up to 500)
  let after: string | null = null;
  for (let page = 0; page < 5; page++) {
    const qs = new URLSearchParams({ limit: '100', raw_json: '1' });
    if (after) qs.set('after', after);
    const res = await fetchJsonSafe(`/subreddits/mine/subscriber.json?${qs.toString()}`, signal);
    if (!res.ok || !res.data) break;
    const listing = res.data as {
      data?: {
        after?: string | null;
        children?: Array<{ data?: { display_name?: string; subreddit_type?: string } }>;
      };
    };
    const children = listing.data?.children;
    if (!Array.isArray(children) || children.length === 0) break;
    for (const child of children) {
      if (child.data?.subreddit_type === 'user') continue;
      addSub(child.data?.display_name);
    }
    after = typeof listing.data?.after === 'string' && listing.data.after ? listing.data.after : null;
    if (!after) break;
  }

  if (subs.length > 0) {
    return subs.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }

  // Tier 2: Fallback to Shreddit left-nav communities partial or /subreddits/mine/ HTML
  for (const url of ['/svc/shreddit/left-nav-communities-section', '/subreddits/mine/']) {
    try {
      const { doc } = await fetchHtmlDocument(url, signal);
      const links = doc.querySelectorAll('a[href^="/r/"]');
      for (const a of Array.from(links)) {
        const href = a.getAttribute('href') || '';
        const match = href.match(/^\/r\/([A-Za-z0-9_]+)\/?$/i);
        if (match && match[1]) addSub(match[1]);
      }
      if (subs.length > 0) break;
    } catch {
      // try next fallback
    }
  }

  return subs.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}
