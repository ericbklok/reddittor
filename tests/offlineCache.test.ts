import { describe, expect, it } from 'vitest';
import {
  estimateJsonBytes,
  formatBytes,
  selectEvictions,
  type EvictionCandidate,
} from '../src/offlineCache';
import { clampOfflineCacheMaxMB } from '../src/storage';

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
