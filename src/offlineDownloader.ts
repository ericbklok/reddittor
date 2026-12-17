import { fetchThread } from './fetcher';
import {
  getOfflineStats,
  getThreadFromCache,
  hasMediaInCache,
  saveFeedToCache,
  saveMediaBlobToCache,
  saveThreadToCache,
} from './offlineCache';
import type { Post } from './types';

export interface OfflineDownloadProgress {
  active: boolean;
  done: number;
  total: number;
  bytesUsed: number;
  maxBytes: number;
  status: string;
}

const MAX_GALLERY_IMAGES_PER_POST = 4;

async function fetchImageBlob(url: string, signal?: AbortSignal): Promise<Blob | null> {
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
  return urls;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

/**
 * Downloads the given feed's posts, comment threads, and images into IndexedDB
 * up to `maxMB`, reporting live progress along the way.
 */
export async function downloadFeedForOffline(options: {
  feedKey: string;
  feedTitle: string;
  posts: Post[];
  maxMB: number;
  signal: AbortSignal;
  onProgress: (progress: OfflineDownloadProgress) => void;
}): Promise<{ downloadedThreads: number; downloadedImages: number; stoppedAtLimit: boolean }> {
  const { feedKey, feedTitle, posts, maxMB, signal, onProgress } = options;
  const maxBytes = Math.max(1, maxMB) * 1024 * 1024;
  const targetPosts = posts.slice(0, 30);

  await saveFeedToCache(feedKey, feedTitle, posts, maxMB);

  let stats = await getOfflineStats();
  let downloadedThreads = 0;
  let downloadedImages = 0;
  let stoppedAtLimit = false;

  onProgress({
    active: true,
    done: 0,
    total: targetPosts.length,
    bytesUsed: stats.totalBytes,
    maxBytes,
    status: `Downloading ${targetPosts.length} posts from ${feedTitle}…`,
  });

  for (let i = 0; i < targetPosts.length; i++) {
    if (signal.aborted) break;
    const post = targetPosts[i];

    // 1. Download thread comments if not already cached
    const existingThread = await getThreadFromCache(post.id);
    if (!existingThread) {
      try {
        const threadData = await fetchThread(post, 'best', signal);
        if (signal.aborted) break;
        await saveThreadToCache(post.id, 'best', threadData, maxMB);
        downloadedThreads += 1;
      } catch {
        // Continue with remaining posts even if one thread fails
      }
      await sleep(140, signal);
      if (signal.aborted) break;
    }

    // 2. Download post images while we have room within the configured cache limit
    stats = await getOfflineStats();
    const imgUrls = collectPostImageUrls(post);
    for (const imgUrl of imgUrls) {
      if (signal.aborted) break;
      if (stats.totalBytes >= maxBytes * 0.96) {
        stoppedAtLimit = true;
        break;
      }
      if (await hasMediaInCache(imgUrl)) continue;
      const blob = await fetchImageBlob(imgUrl, signal);
      if (signal.aborted) break;
      if (blob) {
        const saved = await saveMediaBlobToCache(imgUrl, blob, maxMB);
        if (saved) {
          downloadedImages += 1;
          stats = await getOfflineStats();
        }
      }
    }

    onProgress({
      active: true,
      done: i + 1,
      total: targetPosts.length,
      bytesUsed: stats.totalBytes,
      maxBytes,
      status: stoppedAtLimit
        ? `Cache limit reached (${i + 1}/${targetPosts.length} threads cached)`
        : `Downloaded ${i + 1}/${targetPosts.length} posts (${downloadedImages} images)…`,
    });
  }

  stats = await getOfflineStats();
  onProgress({
    active: false,
    done: targetPosts.length,
    total: targetPosts.length,
    bytesUsed: stats.totalBytes,
    maxBytes,
    status: signal.aborted
      ? `Download paused (${downloadedThreads} threads, ${downloadedImages} images saved)`
      : `Ready offline: ${targetPosts.length} posts (${downloadedImages} images)`,
  });

  return { downloadedThreads, downloadedImages, stoppedAtLimit };
}
