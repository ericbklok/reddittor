import { parseCommentsFromDocument, parseHtml, parsePostsFromDocument, parseThreadFromDocument } from './parser';
import type { CommentNode, CommentSort, FeedPage, FeedSort, MoreCommentsStub, Post, ThreadData } from './types';

export class FetchError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
  }
}

export function buildFeedUrl(subreddits: string[], sort: FeedSort): string {
  const subPath = subreddits.length > 0 ? subreddits.join('+') : 'popular';
  switch (sort) {
    case 'new':
      return `/r/${subPath}/new/`;
    case 'rising':
      return `/r/${subPath}/rising/`;
    case 'top_day':
      return `/r/${subPath}/top/?t=day`;
    case 'top_week':
      return `/r/${subPath}/top/?t=week`;
    case 'top_month':
      return `/r/${subPath}/top/?t=month`;
    case 'hot':
    default:
      return `/r/${subPath}/hot/`;
  }
}

export function buildThreadCommentsUrl(post: Post, sort: CommentSort): string {
  const base = post.permalink.startsWith('/') ? post.permalink : `/${post.permalink}`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}sort=${encodeURIComponent(sort)}`;
}

async function fetchHtmlDocument(url: string, signal?: AbortSignal): Promise<Document> {
  const target = url.startsWith('http') ? url : `${window.location.origin}${url.startsWith('/') ? url : `/${url}`}`;
  const res = await fetch(target, {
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
      retryAfter ? `Reddit rate-limited requests. Try again in ${retryAfter}s.` : 'Reddit rate-limited requests. Please wait a moment.',
      429
    );
  }

  if (!res.ok) {
    throw new FetchError(`Reddit returned HTTP ${res.status}`, res.status);
  }

  const html = await res.text();
  return parseHtml(html);
}

export async function fetchFeedPage(
  subreddits: string[],
  sort: FeedSort,
  nextPageUrl?: string | null,
  signal?: AbortSignal
): Promise<FeedPage> {
  const url = nextPageUrl || buildFeedUrl(subreddits, sort);
  const doc = await fetchHtmlDocument(url, signal);
  return parsePostsFromDocument(doc);
}

export async function fetchThread(
  post: Post,
  sort: CommentSort = 'best',
  signal?: AbortSignal
): Promise<ThreadData> {
  const url = buildThreadCommentsUrl(post, sort);
  const doc = await fetchHtmlDocument(url, signal);
  const parsed = parseThreadFromDocument(doc, post);

  // If the full page didn't inline comments (Shreddit sometimes lazy-loads them),
  // fall back to Reddit's unauthenticated shreddit comments partial endpoint.
  if (parsed.comments.length === 0 && (post.commentCount ?? 1) > 0) {
    const match = post.permalink.match(/^\/r\/([^/]+)\/comments\/([A-Za-z0-9]+)/i);
    if (match) {
      const [, sub, postId] = match;
      try {
        const partialUrl = `/svc/shreddit/comments/r/${encodeURIComponent(sub)}/t3_${encodeURIComponent(postId)}?sort=${encodeURIComponent(sort)}`;
        const partialDoc = await fetchHtmlDocument(partialUrl, signal);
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

export async function fetchMoreComments(
  stub: MoreCommentsStub,
  opAuthor?: string,
  signal?: AbortSignal
): Promise<{ comments: CommentNode[]; moreStubs: MoreCommentsStub[] }> {
  const doc = await fetchHtmlDocument(stub.src, signal);
  const { comments, topLevelMoreStubs } = parseCommentsFromDocument(doc, opAuthor);
  return { comments, moreStubs: topLevelMoreStubs };
}
