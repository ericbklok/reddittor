import { normalizeSubredditName } from '../storage';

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
