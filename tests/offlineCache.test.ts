import { describe, expect, it } from 'vitest';
import {
  estimateJsonBytes,
  formatBytes,
  selectEvictions,
  type EvictionCandidate,
} from '../src/offlineCache';
import { downloadFeedForOffline } from '../src/offlineDownloader';
import { clampOfflineCacheMaxMB } from '../src/storage';
import type { Post } from '../src/types';

function makePost(id: string, sub = 'apple'): Post {
  return {
    id,
    title: `Post ${id}`,
    author: 'tester',
    subreddit: sub,
    permalink: `/r/${sub}/comments/${id}/title/`,
    score: 10,
    commentCount: 5,
    postType: 'image',
    mediaUrls: [`https://i.redd.it/${id}.jpg`],
    isStickied: false,
    isNsfw: false,
    isSpoiler: false,
  };
}

describe('offlineCache utilities', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15.0 MB');
    expect(formatBytes(128 * 1024 * 1024)).toBe('128 MB');
  });

  it('estimates UTF-8 JSON byte length accurately', () => {
    expect(estimateJsonBytes({ a: 'hello' })).toBeGreaterThan(10);
    expect(estimateJsonBytes({ emoji: '✈🔥' })).toBeGreaterThan(14);
  });

  it('evicts oldest media first, then threads, then feeds when exceeding maxBytes', () => {
    const candidates: EvictionCandidate[] = [
      { store: 'feeds', key: 'home:hot', bytes: 100, lastAccessedAt: 10 },
      { store: 'threads', key: 't3_old', bytes: 200, lastAccessedAt: 20 },
      { store: 'threads', key: 't3_new', bytes: 200, lastAccessedAt: 50 },
      { store: 'media', key: 'img_new', bytes: 300, lastAccessedAt: 40 },
      { store: 'media', key: 'img_old', bytes: 300, lastAccessedAt: 15 },
    ];
    // Total = 1100 bytes. Limit = 450 bytes -> need to free >= 650 bytes.
    // Should evict img_old (300), img_new (300), t3_old (200) -> 800 freed, 300 remaining.
    const evicted = selectEvictions(candidates, 450);
    expect(evicted.map((e) => e.key)).toEqual(['img_old', 'img_new', 't3_old']);
  });

  it('returns no evictions when total size is within maxBytes', () => {
    const candidates: EvictionCandidate[] = [
      { store: 'media', key: 'img1', bytes: 100, lastAccessedAt: 1 },
      { store: 'threads', key: 't3_1', bytes: 100, lastAccessedAt: 2 },
    ];
    expect(selectEvictions(candidates, 200)).toEqual([]);
  });

  it('clamps offlineCacheMaxMB to 20..500 MB in 10 MB increments', () => {
    expect(clampOfflineCacheMaxMB(5)).toBe(20);
    expect(clampOfflineCacheMaxMB(999)).toBe(500);
    expect(clampOfflineCacheMaxMB(124)).toBe(120);
    expect(clampOfflineCacheMaxMB(undefined)).toBe(100);
  });
});

describe('downloadFeedForOffline', () => {
  it('downloads more than 30 posts by paginating current feed and then fills remaining cache from favorite subreddits', async () => {
    // 1 MB budget -> fill target is ~983 KB. Each post adds 10 KB thread + 15 KB image = 25 KB.
    // 35 posts from current feed (page 1 = 20, page 2 = 15) = ~875 KB, leaving room for ~4 posts from favorite subs!
    const page1 = Array.from({ length: 20 }, (_, i) => makePost(`t3_p1_${i}`, 'apple'));
    const page2 = Array.from({ length: 15 }, (_, i) => makePost(`t3_p2_${i}`, 'apple'));
    const nbaPosts = Array.from({ length: 10 }, (_, i) => makePost(`t3_nba_${i}`, 'nba'));
    const techPosts = Array.from({ length: 10 }, (_, i) => makePost(`t3_tech_${i}`, 'technology'));

    let totalBytes = 0;
    const savedFeedKeys: string[] = [];
    const cachedThreads = new Set<string>();
    const cachedMedia = new Set<string>();
    const controller = new AbortController();

    const result = await downloadFeedForOffline({
      feedKey: 'apple:hot',
      feedTitle: 'r/apple',
      posts: page1,
      feedTarget: { kind: 'subreddit', subreddit: 'apple' },
      sort: 'hot',
      nextPageUrl: '/r/apple/hot.json?after=t3_p1_19',
      followedSubreddits: ['apple', 'nba', 'technology'],
      currentSubreddit: 'apple',
      maxMB: 1,
      signal: controller.signal,
      onProgress: () => {},
      deps: {
        fetchFeed: async (target, _sort, nextUrl) => {
          if (target.kind === 'subreddit' && target.subreddit === 'apple' && nextUrl) {
            return { posts: page2, nextPageUrl: null };
          }
          if (target.kind === 'subreddit' && target.subreddit === 'nba') {
            return { posts: nbaPosts, nextPageUrl: null };
          }
          if (target.kind === 'subreddit' && target.subreddit === 'technology') {
            return { posts: techPosts, nextPageUrl: null };
          }
          return { posts: [], nextPageUrl: null };
        },
        fetchThread: async (post) => ({ post, comments: [], topLevelMoreStubs: [] }),
        fetchImageBlob: async () => new Blob([new Uint8Array(15 * 1024)], { type: 'image/jpeg' }),
        getOfflineStats: async () => ({
          totalBytes,
          feedCount: savedFeedKeys.length,
          threadCount: cachedThreads.size,
          mediaCount: cachedMedia.size,
          cachedThreadIds: cachedThreads,
        }),
        getThreadFromCache: async (id) => (cachedThreads.has(id) ? { postId: id } : null),
        hasMediaInCache: async (url) => cachedMedia.has(url),
        saveFeedToCache: async (key) => {
          if (!savedFeedKeys.includes(key)) savedFeedKeys.push(key);
        },
        saveThreadToCache: async (postId) => {
          cachedThreads.add(postId);
          totalBytes += 10 * 1024;
        },
        saveMediaBlobToCache: async (url, blob) => {
          cachedMedia.add(url);
          totalBytes += blob.size;
          return true;
        },
        sleep: async () => {},
      },
    });

    // Must exceed the old 30-post cap, spill into r/nba (skipping already-downloaded r/apple), and stop at cache limit
    expect(result.processedPosts).toBeGreaterThan(35);
    expect(result.stoppedAtLimit).toBe(true);
    expect(result.favoriteSubsDownloaded).toContain('nba');
    expect(result.favoriteSubsDownloaded).not.toContain('apple');
    expect(savedFeedKeys).toContain('apple:hot');
    expect(savedFeedKeys).toContain('nba:hot');
  });
});
