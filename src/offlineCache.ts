import type { CommentSort, Post, ThreadData } from './types';

const DB_NAME = 'reddittor_offline_v1';
const DB_VERSION = 1;
const STORE_FEEDS = 'feeds';
const STORE_THREADS = 'threads';
const STORE_MEDIA = 'media';

export interface CachedFeedRecord {
  key: string;
  title: string;
  posts: Post[];
  bytes: number;
  savedAt: number;
  lastAccessedAt: number;
}

export interface CachedThreadRecord {
  postId: string;
  sort: CommentSort;
  data: ThreadData;
  bytes: number;
  savedAt: number;
  lastAccessedAt: number;
}

export interface CachedMediaRecord {
  url: string;
  blob: Blob;
  contentType: string;
  bytes: number;
  savedAt: number;
  lastAccessedAt: number;
}

export interface OfflineCacheStats {
  totalBytes: number;
  feedCount: number;
  threadCount: number;
  mediaCount: number;
  cachedThreadIds: Set<string>;
}

export interface EvictionCandidate {
  store: 'media' | 'threads' | 'feeds';
  key: string;
  bytes: number;
  lastAccessedAt: number;
}

const objectUrlCache = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function estimateJsonBytes(value: unknown): number {
  try {
    const str = JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).byteLength;
    }
    return str.length * 2;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

/**
 * Pure LRU eviction planner: selects which records to delete so totalBytes <= maxBytes.
 * Evicts media first (largest consumer), then threads, then feeds, oldest lastAccessedAt first.
 */
export function selectEvictions(
  candidates: EvictionCandidate[],
  maxBytes: number
): EvictionCandidate[] {
  const limit = Math.max(0, maxBytes);
  let total = candidates.reduce((sum, c) => sum + c.bytes, 0);
  if (total <= limit) return [];

  const priority: Record<EvictionCandidate['store'], number> = {
    media: 0,
    threads: 1,
    feeds: 2,
  };

  const sorted = [...candidates].sort((a, b) => {
    if (priority[a.store] !== priority[b.store]) {
      return priority[a.store] - priority[b.store];
    }
    return a.lastAccessedAt - b.lastAccessedAt;
  });

  const toDelete: EvictionCandidate[] = [];
  for (const item of sorted) {
    if (total <= limit) break;
    toDelete.push(item);
    total -= item.bytes;
  }
  return toDelete;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_FEEDS)) {
          db.createObjectStore(STORE_FEEDS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_THREADS)) {
          db.createObjectStore(STORE_THREADS, { keyPath: 'postId' });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          db.createObjectStore(STORE_MEDIA, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function enforceCacheLimit(maxMB: number): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  const maxBytes = Math.max(1, maxMB) * 1024 * 1024;
  const [feeds, threads, media] = await Promise.all([
    idbGetAll<CachedFeedRecord>(db, STORE_FEEDS),
    idbGetAll<CachedThreadRecord>(db, STORE_THREADS),
    idbGetAll<CachedMediaRecord>(db, STORE_MEDIA),
  ]);

  const candidates: EvictionCandidate[] = [
    ...feeds.map((f) => ({
      store: 'feeds' as const,
      key: f.key,
      bytes: f.bytes || 0,
      lastAccessedAt: f.lastAccessedAt || f.savedAt || 0,
    })),
    ...threads.map((t) => ({
      store: 'threads' as const,
      key: t.postId,
      bytes: t.bytes || 0,
      lastAccessedAt: t.lastAccessedAt || t.savedAt || 0,
    })),
    ...media.map((m) => ({
      store: 'media' as const,
      key: m.url,
      bytes: m.bytes || 0,
      lastAccessedAt: m.lastAccessedAt || m.savedAt || 0,
    })),
  ];

  const evictions = selectEvictions(candidates, maxBytes);
  for (const item of evictions) {
    if (item.store === 'media') {
      const existingUrl = objectUrlCache.get(item.key);
      if (existingUrl) {
        URL.revokeObjectURL(existingUrl);
        objectUrlCache.delete(item.key);
      }
      await idbDelete(db, STORE_MEDIA, item.key);
    } else if (item.store === 'threads') {
      await idbDelete(db, STORE_THREADS, item.key);
    } else {
      await idbDelete(db, STORE_FEEDS, item.key);
    }
  }
}

export async function saveFeedToCache(
  key: string,
  title: string,
  posts: Post[],
  maxMB: number
): Promise<void> {
  if (posts.length === 0) return;
  const db = await openOfflineDb();
  if (!db) return;

  const now = Date.now();
  const record: CachedFeedRecord = {
    key,
    title,
    posts,
    bytes: estimateJsonBytes(posts),
    savedAt: now,
    lastAccessedAt: now,
  };
  await idbPut(db, STORE_FEEDS, record);
  await enforceCacheLimit(maxMB);
}

export async function getFeedFromCache(key: string): Promise<CachedFeedRecord | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  const record = await idbGet<CachedFeedRecord>(db, STORE_FEEDS, key);
  if (!record) return null;
  // Touch LRU timestamp asynchronously
  void idbPut(db, STORE_FEEDS, { ...record, lastAccessedAt: Date.now() });
  return record;
}

export async function saveThreadToCache(
  postId: string,
  sort: CommentSort,
  data: ThreadData,
  maxMB: number
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  const now = Date.now();
  const record: CachedThreadRecord = {
    postId,
    sort,
    data,
    bytes: estimateJsonBytes(data),
    savedAt: now,
    lastAccessedAt: now,
  };
  await idbPut(db, STORE_THREADS, record);
  await enforceCacheLimit(maxMB);
}

export async function getThreadFromCache(postId: string): Promise<CachedThreadRecord | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  const record = await idbGet<CachedThreadRecord>(db, STORE_THREADS, postId);
  if (!record) return null;
  void idbPut(db, STORE_THREADS, { ...record, lastAccessedAt: Date.now() });
  return record;
}

export async function hasMediaInCache(url: string): Promise<boolean> {
  if (objectUrlCache.has(url)) return true;
  const db = await openOfflineDb();
  if (!db) return false;
  const record = await idbGet<CachedMediaRecord>(db, STORE_MEDIA, url);
  return Boolean(record);
}

export async function saveMediaBlobToCache(
  url: string,
  blob: Blob,
  maxMB: number
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  const maxBytes = Math.max(1, maxMB) * 1024 * 1024;
  // Skip any single asset exceeding 25% of budget or 15 MB
  const singleCap = Math.min(15 * 1024 * 1024, Math.floor(maxBytes * 0.25));
  if (blob.size === 0 || blob.size > singleCap) return false;

  const now = Date.now();
  const record: CachedMediaRecord = {
    url,
    blob,
    contentType: blob.type || 'image/jpeg',
    bytes: blob.size,
    savedAt: now,
    lastAccessedAt: now,
  };
  const ok = await idbPut(db, STORE_MEDIA, record);
  if (ok) {
    await enforceCacheLimit(maxMB);
  }
  return ok;
}

export async function resolveOfflineMediaUrl(url: string): Promise<string | null> {
  const cached = objectUrlCache.get(url);
  if (cached) return cached;

  const db = await openOfflineDb();
  if (!db) return null;
  const record = await idbGet<CachedMediaRecord>(db, STORE_MEDIA, url);
  if (!record || !record.blob) return null;

  const objUrl = URL.createObjectURL(record.blob);
  objectUrlCache.set(url, objUrl);
  void idbPut(db, STORE_MEDIA, { ...record, lastAccessedAt: Date.now() });
  return objUrl;
}

export async function getAllCachedPosts(): Promise<Post[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  const [feeds, threads] = await Promise.all([
    idbGetAll<CachedFeedRecord>(db, STORE_FEEDS),
    idbGetAll<CachedThreadRecord>(db, STORE_THREADS),
  ]);

  const byId = new Map<string, { post: Post; savedAt: number }>();

  for (const thread of threads) {
    if (thread.data.post) {
      byId.set(thread.postId, { post: thread.data.post, savedAt: thread.savedAt });
    }
  }
  for (const feed of feeds) {
    for (const post of feed.posts) {
      const existing = byId.get(post.id);
      if (!existing || feed.savedAt > existing.savedAt) {
        byId.set(post.id, { post, savedAt: feed.savedAt });
      }
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((entry) => entry.post);
}

export async function getOfflineStats(): Promise<OfflineCacheStats> {
  const db = await openOfflineDb();
  if (!db) {
    return {
      totalBytes: 0,
      feedCount: 0,
      threadCount: 0,
      mediaCount: 0,
      cachedThreadIds: new Set(),
    };
  }

  const [feeds, threads, media] = await Promise.all([
    idbGetAll<CachedFeedRecord>(db, STORE_FEEDS),
    idbGetAll<CachedThreadRecord>(db, STORE_THREADS),
    idbGetAll<CachedMediaRecord>(db, STORE_MEDIA),
  ]);

  const totalBytes =
    feeds.reduce((s, f) => s + (f.bytes || 0), 0) +
    threads.reduce((s, t) => s + (t.bytes || 0), 0) +
    media.reduce((s, m) => s + (m.bytes || 0), 0);

  return {
    totalBytes,
    feedCount: feeds.length,
    threadCount: threads.length,
    mediaCount: media.length,
    cachedThreadIds: new Set(threads.map((t) => t.postId)),
  };
}

export async function clearOfflineCache(): Promise<void> {
  for (const objUrl of objectUrlCache.values()) {
    URL.revokeObjectURL(objUrl);
  }
  objectUrlCache.clear();

  const db = await openOfflineDb();
  if (!db) return;
  await Promise.all([
    idbClear(db, STORE_FEEDS),
    idbClear(db, STORE_THREADS),
    idbClear(db, STORE_MEDIA),
  ]);
}
