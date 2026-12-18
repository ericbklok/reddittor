import { normalizeSubredditName } from '../storage';
import type { Post } from '../types';

export interface RedditPostLinkRef {
  id: string;
  subreddit: string;
  permalink: string;
}

/**
 * If an `<a>` href points to a subreddit root/listing (e.g. `/r/nba`,
 * `https://www.reddit.com/r/nba/`, `/r/nba/top`), returns the normalized
 * subreddit name (`"nba"`). Returns `null` for post permalinks (`/r/nba/comments/...`)
 * or external links.
 */
export function extractSubredditFromHref(href: string | null | undefined): string | null {
  if (!href) return null;
  let pathname = href.trim();
  if (!pathname) return null;

  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    try {
      const parsed = new URL(pathname);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'reddit.com' && !host.endsWith('.reddit.com')) {
        return null;
      }
      pathname = parsed.pathname;
    } catch {
      return null;
    }
  }

  // Match /r/<name> optionally followed by a feed sort, NOT /comments/ or /wiki/
  const match = pathname.match(/^\/r\/([A-Za-z0-9_]{2,21})(?:\/(?:hot|new|top|rising|best)?)?\/?$/i);
  if (!match || !match[1]) return null;
  const sub = normalizeSubredditName(match[1]);
  if (!sub) return null;
  const lower = sub.toLowerCase();
  if (lower === 'all' || lower === 'popular') return null;
  return sub;
}

/**
 * Extracts a Reddit post reference from a full URL or pathname such as:
 * - `/r/technology/comments/abc123/some_slug/`
 * - `/r/technology/comments/abc123/some_slug/def456/` (comment permalink -> opens parent post)
 * - `/comments/abc123/`
 * - `https://www.reddit.com/r/technology/comments/abc123/...`
 * - `https://redd.it/abc123`
 */
export function extractPostFromHref(href: string | null | undefined): RedditPostLinkRef | null {
  if (!href) return null;
  let pathname = href.trim();
  if (!pathname) return null;

  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    try {
      const parsed = new URL(pathname);
      const host = parsed.hostname.toLowerCase();
      if (host === 'redd.it') {
        const shortMatch = parsed.pathname.match(/^\/([A-Za-z0-9]{4,12})\/?$/i);
        if (shortMatch && shortMatch[1]) {
          const postId = shortMatch[1];
          return {
            id: `t3_${postId}`,
            subreddit: '',
            permalink: `/comments/${postId}/`,
          };
        }
        return null;
      }
      if (host !== 'reddit.com' && !host.endsWith('.reddit.com')) {
        return null;
      }
      pathname = parsed.pathname;
    } catch {
      return null;
    }
  }

  const subPostMatch = pathname.match(
    /^\/r\/([A-Za-z0-9_]{2,21})\/comments\/([A-Za-z0-9]{4,12})(?:\/([^/?#]+))?/i
  );
  if (subPostMatch && subPostMatch[1] && subPostMatch[2]) {
    const subreddit = subPostMatch[1];
    const postId = subPostMatch[2];
    const slug = subPostMatch[3];
    return {
      id: `t3_${postId}`,
      subreddit,
      permalink: slug
        ? `/r/${subreddit}/comments/${postId}/${slug}/`
        : `/r/${subreddit}/comments/${postId}/`,
    };
  }

  const rootPostMatch = pathname.match(/^\/comments\/([A-Za-z0-9]{4,12})(?:\/([^/?#]+))?/i);
  if (rootPostMatch && rootPostMatch[1]) {
    const postId = rootPostMatch[1];
    const slug = rootPostMatch[2];
    return {
      id: `t3_${postId}`,
      subreddit: '',
      permalink: slug ? `/comments/${postId}/${slug}/` : `/comments/${postId}/`,
    };
  }

  return null;
}

export function createBootstrapPost(ref: RedditPostLinkRef): Post {
  return {
    id: ref.id,
    title: 'Loading post…',
    author: '',
    subreddit: ref.subreddit || 'reddit',
    permalink: ref.permalink,
    score: null,
    commentCount: null,
    postType: 'unknown',
    mediaUrls: [],
    isStickied: false,
    isNsfw: false,
    isSpoiler: false,
  };
}
