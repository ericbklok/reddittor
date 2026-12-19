import type { Post } from '../types';

export function getCanonicalPostUrl(post: Post): string {
  const path = post.permalink.startsWith('/') ? post.permalink : `/${post.permalink}`;
  return `https://www.reddit.com${path}`;
}

/**
 * Share a post using the native iOS/iPadOS Share Sheet (`navigator.share`) when available,
 * falling back to copying the canonical link to the clipboard.
 */
export async function sharePostLink(post: Post): Promise<'shared' | 'copied' | 'failed'> {
  const url = getCanonicalPostUrl(post);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: post.title, url });
      return 'shared';
    } catch (err: unknown) {
      // User dismissed the iOS Share Sheet — do not treat as an error
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      // fall through
    }
  }

  return 'failed';
}
