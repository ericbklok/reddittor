import { parseJsonFeedListing, parseJsonThreadResponse, parseMoreChildrenJson } from './jsonParser';
import {
  findFeedPartialUrls,
  parseCommentsFromDocument,
  parseHtml,
  parsePostsFromDocument,
  parseThreadFromDocument,
} from './parser';
import type { CommentNode, CommentSort, FeedPage, FeedSort, MoreCommentsStub, Post, ThreadData } from './types';

const THREAD_CACHE_TTL_MS = 3 * 60 * 1000;
const THREAD_CACHE_MAX = 24;
const threadMemoryCache = new Map<string, { data: ThreadData; fetchedAt: number }>();
const inflightThreadPrefetches = new Set<string>();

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

export function isJsonRateLimited(): boolean {
  return Date.now() < jsonRateLimitUntil;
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

export async function fetchThread(
  post: Post,
  sort: CommentSort = 'best',
  signal?: AbortSignal
): Promise<ThreadData> {
  const cached = getCachedThreadMemory(post.id, sort);
  if (cached) return cached;

  // Tier 1: Same-origin Reddit JSON thread + full nested comment tree (up to 500 + more stubs)
  const jsonRes = await fetchJsonSafe(buildJsonThreadUrl(post, sort), signal);
  if (jsonRes.ok && jsonRes.data) {
    const parsedJson = parseJsonThreadResponse(jsonRes.data, post, sort);
    if (
      parsedJson &&
      (parsedJson.comments.length > 0 ||
        (parsedJson.post?.commentCount ?? post.commentCount ?? 1) === 0 ||
        Boolean(parsedJson.post && post.title === 'Loading post…'))
    ) {
      putCachedThreadMemory(post.id, sort, parsedJson);
      return parsedJson;
    }
  }

  // Tier 2: Shreddit HTML thread + /svc/shreddit/comments partial fallback (not cached in memory so JSON retries later)
  const url = buildThreadCommentsUrl(post, sort);
  const { doc } = await fetchHtmlDocument(url, signal);
  const parsed = parseThreadFromDocument(doc, post);

  if (parsed.comments.length === 0 && (post.commentCount ?? 1) > 0) {
    const match = post.permalink.match(/^\/r\/([^/]+)\/comments\/([A-Za-z0-9]+)/i);
    if (match) {
      const [, sub, postId] = match;
      try {
        const partialUrl = `/svc/shreddit/comments/r/${encodeURIComponent(sub)}/t3_${encodeURIComponent(postId)}?sort=${encodeURIComponent(sort)}`;
        const { doc: partialDoc } = await fetchHtmlDocument(partialUrl, signal);
        const partialComments = parseCommentsFromDocument(partialDoc, parsed.post?.author ?? post.author);
        return {
          post: parsed.post ?? post,
          comments: partialComments.comments,
          topLevelMoreStubs: partialComments.topLevelMoreStubs,
        };
      } catch {
        // Return whatever we already parsed
      }
    }
  }

  return parsed;
}

/**
 * Quietly prefetch a post's thread JSON into memory so tapping it opens comments instantaneously.
 */
export function prefetchThread(post: Post, sort: CommentSort = 'best'): void {
  if (isJsonRateLimited()) return;
  const key = threadCacheKey(post.id, sort);
  if (getCachedThreadMemory(post.id, sort) || inflightThreadPrefetches.has(key)) return;
  inflightThreadPrefetches.add(key);
  void fetchJsonSafe(buildJsonThreadUrl(post, sort))
    .then((jsonRes) => {
      if (jsonRes.ok && jsonRes.data) {
        const parsed = parseJsonThreadResponse(jsonRes.data, post, sort);
        if (parsed) {
          putCachedThreadMemory(post.id, sort, parsed);
        }
      }
    })
    .catch(() => {
      // Prefetch is best-effort
    })
    .finally(() => {
      inflightThreadPrefetches.delete(key);
    });
}

function rebaseCommentDepths(nodes: CommentNode[], baseDepth: number): CommentNode[] {
  return nodes.map((node) => ({
    ...node,
    depth: baseDepth,
    children: rebaseCommentDepths(node.children, baseDepth + 1),
    moreStubs: node.moreStubs.map((s) => ({ ...s, depth: baseDepth + 1 })),
  }));
}

async function fetchCommentSubtreeById(
  postPermalink: string,
  commentId: string,
  sort: CommentSort,
  signal?: AbortSignal
): Promise<ThreadData | null> {
  const withoutQuery = postPermalink.split(/[?#]/)[0] || postPermalink;
  const cleanPost = (withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`).replace(/\/+$/, '');
  const shortId = commentId.replace(/^t1_/i, '');
  const url = `${cleanPost}/${encodeURIComponent(shortId)}.json?raw_json=1&limit=500&depth=10&sort=${encodeURIComponent(sort)}`;
  const res = await fetchJsonSafe(url, signal);
  if (!res.ok || !res.data) return null;
  return parseJsonThreadResponse(res.data, undefined, sort);
}

export async function fetchMoreComments(
  stub: MoreCommentsStub,
  opAuthor?: string,
  signal?: AbortSignal,
  allowDirectFallback = true
): Promise<{ comments: CommentNode[]; moreStubs: MoreCommentsStub[] }> {
  const sort = stub.sort || 'best';

  // Case A: "Continue this thread" stub at deep nesting (childrenIds empty, parentId set)
  if (stub.src === '/api/morechildren.json' && (!stub.childrenIds || stub.childrenIds.length === 0)) {
    if (allowDirectFallback && stub.parentId && stub.postPermalink) {
      const subtree = await fetchCommentSubtreeById(stub.postPermalink, stub.parentId, sort, signal);
      if (subtree && subtree.comments.length > 0) {
        const parentNode = subtree.comments.find((c) => c.id === stub.parentId) ?? subtree.comments[0];
        const children = rebaseCommentDepths(parentNode.children, stub.depth);
        return { comments: children, moreStubs: parentNode.moreStubs };
      }
    }
    return { comments: [], moreStubs: [] };
  }

  // Case B: Reddit JSON more-children stub with explicit childrenIds
  if (stub.childrenIds && stub.childrenIds.length > 0) {
    // Tier 1: Try /api/morechildren.json with a 50-ID batch (1 single HTTP request)
    if (stub.linkId && !isJsonRateLimited()) {
      const batch = stub.childrenIds.slice(0, 50);
      const remainingIds = stub.childrenIds.slice(50);
      const params = new URLSearchParams({
        api_type: 'json',
        raw_json: '1',
        limit_children: 'false',
        link_id: stub.linkId,
        children: batch.join(','),
        sort,
      });
      const res = await fetchJsonSafe(`/api/morechildren.json?${params.toString()}`, signal);
      if (res.ok && res.data) {
        const parsed = parseMoreChildrenJson(
          res.data,
          stub.depth,
          opAuthor,
          stub.linkId,
          sort,
          stub.postPermalink
        );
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

    // Tier 2 (Manual click fallback only): Fetch up to 3 comment subtrees sequentially via native permalink JSON
    if (allowDirectFallback && stub.postPermalink && !isJsonRateLimited()) {
      const directBatch = stub.childrenIds.slice(0, 3);
      const remainingIds = stub.childrenIds.slice(3);
      const comments: CommentNode[] = [];
      const moreStubs: MoreCommentsStub[] = [];
      for (const cid of directBatch) {
        if (signal?.aborted || isJsonRateLimited()) break;
        const subtree = await fetchCommentSubtreeById(stub.postPermalink, cid, sort, signal);
        if (!subtree) continue;
        comments.push(...rebaseCommentDepths(subtree.comments, stub.depth));
        moreStubs.push(...subtree.topLevelMoreStubs);
      }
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
      if (comments.length > 0 || remainingIds.length > 0) {
        return { comments, moreStubs };
      }
    }

    return { comments: [], moreStubs: [] };
  }

  // Tier 3: Legacy Shreddit HTML partial fallback
  const { doc } = await fetchHtmlDocument(stub.src, signal);
  const { comments, topLevelMoreStubs } = parseCommentsFromDocument(doc, opAuthor);
  return { comments, moreStubs: topLevelMoreStubs };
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
