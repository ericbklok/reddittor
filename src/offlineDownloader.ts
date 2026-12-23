import { fetchFeedPage, fetchThread, type FeedTarget } from './fetcher';
import {
  formatBytes,
  getOfflineStats,
  getThreadFromCache,
  hasMediaInCache,
  saveFeedToCache,
  saveMediaBlobToCache,
  saveThreadToCache,
  type OfflineCacheStats,
} from './offlineCache';
import type { FeedPage, FeedSort, Post, ThreadData } from './types';

export interface OfflineDownloadProgress {
  active: boolean;
  done: number;
  total: number;
  bytesUsed: number;
  maxBytes: number;
  status: string;
}

export interface OfflineDownloaderDeps {
  fetchFeed: (
    target: FeedTarget,
    sort: FeedSort,
    nextPageUrl?: string | null,
    signal?: AbortSignal
  ) => Promise<FeedPage>;
  fetchThread: (post: Post, sort: 'best', signal?: AbortSignal) => Promise<ThreadData>;
  fetchImageBlob: (url: string, signal?: AbortSignal) => Promise<Blob | null>;
  getOfflineStats: () => Promise<OfflineCacheStats>;
  getThreadFromCache: (postId: string) => Promise<unknown>;
  hasMediaInCache: (url: string) => Promise<boolean>;
  saveFeedToCache: (key: string, title: string, posts: Post[], maxMB: number) => Promise<void>;
  saveThreadToCache: (postId: string, sort: 'best', data: ThreadData, maxMB: number) => Promise<void>;
  saveMediaBlobToCache: (url: string, blob: Blob, maxMB: number) => Promise<boolean>;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
}

const MAX_GALLERY_IMAGES_PER_POST = 6;
const MAX_PAGES_CURRENT_FEED = 12;
const MAX_PAGES_PER_FAVORITE_SUB = 4;
const CACHE_FILL_RATIO = 0.96;

async function defaultFetchImageBlob(url: string, signal?: AbortSignal): Promise<Blob | null> {
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return blob;
  } catch {
    return null;
  }
}

function collectPostImageUrls(post: Post): string[] {
  const urls: string[] = [];
  if (post.mediaUrls.length > 0) {
    urls.push(...post.mediaUrls.slice(0, MAX_GALLERY_IMAGES_PER_POST));
  }
  if (post.videoPosterUrl && !urls.includes(post.videoPosterUrl)) {
    urls.push(post.videoPosterUrl);
  }
  if (urls.length === 0 && post.thumbnailUrl && post.thumbnailUrl.startsWith('http')) {
    urls.push(post.thumbnailUrl);
  }
  return urls;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

/**
 * Downloads posts, comment threads, and images from the current feed (paginating
 * beyond the initial page), and if cache space remains, round-robins through the
 * user's favorite subreddits until the configured `maxMB` cache limit is filled.
 */
export async function downloadFeedForOffline(options: {
  feedKey: string;
  feedTitle: string;
  posts: Post[];
  feedTarget?: FeedTarget;
  sort?: FeedSort;
  nextPageUrl?: string | null;
  followedSubreddits?: string[];
  currentSubreddit?: string | null;
  maxMB: number;
  signal: AbortSignal;
  onProgress: (progress: OfflineDownloadProgress) => void;
  deps?: Partial<OfflineDownloaderDeps>;
}): Promise<{
  downloadedThreads: number;
  downloadedImages: number;
  processedPosts: number;
  favoriteSubsDownloaded: string[];
  stoppedAtLimit: boolean;
}> {
  const {
    feedKey,
    feedTitle,
    posts,
    feedTarget,
    sort = 'hot',
    nextPageUrl = null,
    followedSubreddits = [],
    currentSubreddit = null,
    maxMB,
    signal,
    onProgress,
  } = options;

  const deps: OfflineDownloaderDeps = {
    fetchFeed: fetchFeedPage,
    fetchThread,
    fetchImageBlob: defaultFetchImageBlob,
    getOfflineStats,
    getThreadFromCache,
    hasMediaInCache,
    saveFeedToCache,
    saveThreadToCache,
    saveMediaBlobToCache,
    sleep: defaultSleep,
    ...options.deps,
  };

  const maxBytes = Math.max(1, maxMB) * 1024 * 1024;
  const fillTargetBytes = Math.floor(maxBytes * CACHE_FILL_RATIO);

  let stats = await deps.getOfflineStats();
  let downloadedThreads = 0;
  let downloadedImages = 0;
  let processedPosts = 0;
  let totalQueued = posts.length;
  let stoppedAtLimit = stats.totalBytes >= fillTargetBytes;
  const seenPostIds = new Set<string>();
  const favoriteSubsSet = new Set<string>();

  const emitProgress = (active: boolean, status: string) => {
    onProgress({
      active,
      done: processedPosts,
      total: Math.max(1, totalQueued),
      bytesUsed: stats.totalBytes,
      maxBytes,
      status,
    });
  };

  if (posts.length > 0) {
    await deps.saveFeedToCache(feedKey, feedTitle, posts, maxMB);
    stats = await deps.getOfflineStats();
  }

  emitProgress(
    true,
    `Filling cache (${formatBytes(stats.totalBytes)} / ${maxMB} MB) from ${feedTitle}…`
  );

  const downloadPostsBatch = async (batch: Post[], sourceLabel: string): Promise<void> => {
    for (const post of batch) {
      if (signal.aborted) return;
      if (seenPostIds.has(post.id)) continue;
      seenPostIds.add(post.id);

      stats = await deps.getOfflineStats();
      if (stats.totalBytes >= fillTargetBytes) {
        stoppedAtLimit = true;
        return;
      }

      // 1. Download thread comments if not already cached
      const existingThread = await deps.getThreadFromCache(post.id);
      if (!existingThread) {
        try {
          const threadData = await deps.fetchThread(post, 'best', signal);
          if (signal.aborted) return;
          await deps.saveThreadToCache(post.id, 'best', threadData, maxMB);
          downloadedThreads += 1;
        } catch {
          // Continue with remaining posts even if one thread fails
        }
        await deps.sleep(140, signal);
        if (signal.aborted) return;
      }

      // 2. Download post images while we have room within the configured cache limit
      stats = await deps.getOfflineStats();
      if (stats.totalBytes >= fillTargetBytes) {
        stoppedAtLimit = true;
        processedPosts += 1;
        emitProgress(
          true,
          `Cache limit reached (${formatBytes(stats.totalBytes)} / ${maxMB} MB)`
        );
        return;
      }

      const imgUrls = collectPostImageUrls(post);
      for (const imgUrl of imgUrls) {
        if (signal.aborted) return;
        if (stats.totalBytes >= fillTargetBytes) {
          stoppedAtLimit = true;
          break;
        }
        if (await deps.hasMediaInCache(imgUrl)) continue;
        const blob = await deps.fetchImageBlob(imgUrl, signal);
        if (signal.aborted) return;
        if (blob) {
          const saved = await deps.saveMediaBlobToCache(imgUrl, blob, maxMB);
          if (saved) {
            downloadedImages += 1;
            stats = await deps.getOfflineStats();
          }
        }
      }

      processedPosts += 1;
      emitProgress(
        true,
        stoppedAtLimit
          ? `Cache limit reached (${formatBytes(stats.totalBytes)} / ${maxMB} MB)`
          : `${sourceLabel}: ${processedPosts} posts · ${downloadedImages} images (${formatBytes(stats.totalBytes)} / ${maxMB} MB)`
      );

      if (stoppedAtLimit) return;
    }
  };

  // Phase 1: Download current feed (initial posts + paginated pages until cache is full or feed ends)
  const currentFeedPosts = [...posts];
  const currentFeedPostIds = new Set(posts.map((p) => p.id));

  await downloadPostsBatch(currentFeedPosts, feedTitle);

  let cursor = nextPageUrl;
  let currentFeedPages = 1;
  while (
    !signal.aborted &&
    !stoppedAtLimit &&
    feedTarget &&
    cursor &&
    currentFeedPages < MAX_PAGES_CURRENT_FEED
  ) {
    emitProgress(
      true,
      `Loading more from ${feedTitle} (${formatBytes(stats.totalBytes)} / ${maxMB} MB)…`
    );
    try {
      const page = await deps.fetchFeed(feedTarget, sort, cursor, signal);
      if (signal.aborted) break;
      const freshPosts = page.posts.filter((p) => !currentFeedPostIds.has(p.id));
      if (freshPosts.length === 0) break;

      for (const p of freshPosts) {
        currentFeedPostIds.add(p.id);
        currentFeedPosts.push(p);
      }
      totalQueued += freshPosts.length;
      cursor = page.nextPageUrl;
      currentFeedPages += 1;

      await deps.saveFeedToCache(feedKey, feedTitle, currentFeedPosts, maxMB);
      await downloadPostsBatch(freshPosts, feedTitle);

      if (!stoppedAtLimit && !signal.aborted && cursor) {
        await deps.sleep(200, signal);
      }
    } catch {
      break;
    }
  }

  // Phase 2: If cache space remains, round-robin through favorite/followed subreddits
  if (!signal.aborted && !stoppedAtLimit && followedSubreddits.length > 0) {
    const currentSubLower = currentSubreddit?.toLowerCase() ?? null;
    const seenSubs = new Set<string>();
    const favoriteQueue: Array<{
      sub: string;
      posts: Post[];
      postIds: Set<string>;
      nextPageUrl: string | null | undefined; // undefined = page 1 not yet fetched
      pagesFetched: number;
      exhausted: boolean;
    }> = [];

    for (const rawSub of followedSubreddits) {
      const sub = rawSub.trim().replace(/^r\//i, '');
      const lower = sub.toLowerCase();
      if (!sub || seenSubs.has(lower) || (currentSubLower && lower === currentSubLower)) {
        continue;
      }
      seenSubs.add(lower);
      favoriteQueue.push({
        sub,
        posts: [],
        postIds: new Set(),
        nextPageUrl: undefined,
        pagesFetched: 0,
        exhausted: false,
      });
    }

    for (let round = 0; round < MAX_PAGES_PER_FAVORITE_SUB; round++) {
      if (signal.aborted || stoppedAtLimit) break;
      let anyProgressInRound = false;

      for (const entry of favoriteQueue) {
        if (signal.aborted || stoppedAtLimit) break;
        if (entry.exhausted) continue;

        stats = await deps.getOfflineStats();
        if (stats.totalBytes >= fillTargetBytes) {
          stoppedAtLimit = true;
          break;
        }

        const pageCursor = entry.nextPageUrl === undefined ? null : entry.nextPageUrl;
        if (entry.pagesFetched > 0 && !pageCursor) {
          entry.exhausted = true;
          continue;
        }

        emitProgress(
          true,
          `Filling cache from r/${entry.sub} (${formatBytes(stats.totalBytes)} / ${maxMB} MB)…`
        );

        try {
          const page = await deps.fetchFeed(
            { kind: 'subreddit', subreddit: entry.sub },
            'hot',
            pageCursor,
            signal
          );
          if (signal.aborted) break;

          const freshPosts = page.posts.filter((p) => !entry.postIds.has(p.id));
          if (freshPosts.length === 0) {
            entry.exhausted = true;
            continue;
          }

          anyProgressInRound = true;
          for (const p of freshPosts) {
            entry.postIds.add(p.id);
            entry.posts.push(p);
          }
          totalQueued += freshPosts.length;
          entry.nextPageUrl = page.nextPageUrl;
          entry.pagesFetched += 1;
          if (!entry.nextPageUrl) {
            entry.exhausted = true;
          }

          favoriteSubsSet.add(entry.sub);
          await deps.saveFeedToCache(`${entry.sub}:hot`, `r/${entry.sub}`, entry.posts, maxMB);
          await downloadPostsBatch(freshPosts, `r/${entry.sub}`);

          if (!stoppedAtLimit && !signal.aborted) {
            await deps.sleep(200, signal);
          }
        } catch {
          entry.exhausted = true;
        }
      }

      if (!anyProgressInRound) break;
    }
  }

  stats = await deps.getOfflineStats();
  const favSuffix =
    favoriteSubsSet.size > 0
      ? ` + ${favoriteSubsSet.size} favorite ${favoriteSubsSet.size === 1 ? 'sub' : 'subs'}`
      : '';
  emitProgress(
    false,
    signal.aborted
      ? `Download paused (${processedPosts} posts, ${downloadedImages} images · ${formatBytes(stats.totalBytes)} / ${maxMB} MB)`
      : stoppedAtLimit
      ? `Cache full (${formatBytes(stats.totalBytes)} / ${maxMB} MB): ${processedPosts} posts, ${downloadedImages} images${favSuffix}`
      : `Ready offline: ${processedPosts} posts, ${downloadedImages} images${favSuffix} (${formatBytes(stats.totalBytes)} / ${maxMB} MB)`
  );

  return {
    downloadedThreads,
    downloadedImages,
    processedPosts,
    favoriteSubsDownloaded: Array.from(favoriteSubsSet),
    stoppedAtLimit,
  };
}
