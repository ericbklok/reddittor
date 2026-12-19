import type { Post, ScrollBookmark, UserPreferences } from './types';

const PREFS_KEY = 'reddittor:v1:prefs';
const READ_POSTS_KEY = 'reddittor:v1:readPosts';
const SCROLL_KEY = 'reddittor:v1:scroll';
const SAVED_POSTS_KEY = 'reddittor:v1:savedPosts';
const RECENT_SUBS_KEY = 'reddittor:v1:recentSubs';
const MAX_READ_POSTS = 2000;
const MAX_SAVED_POSTS = 200;
const MAX_RECENT_SUBS = 15;

export const DEFAULT_PREFS: UserPreferences = {
  followedSubreddits: ['technology', 'apple', 'ios', 'ipad', 'programming', 'worldnews'],
  theme: 'auto',
  density: 'comfortable',
  imageMaxHeight: 420,
  muteAll: true,
  autoPlayVideos: true,
  showVideoTimeline: true,
  hideAutoMod: false,
  hideNsfw: false,
  offlineMode: false,
  offlineCacheMaxMB: 100,
  splitPaneWidthPct: 46,
  mobileSplitHeightPct: 46,
  motion: 'smooth',
};

function clampImageHeight(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return DEFAULT_PREFS.imageMaxHeight;
  return Math.max(180, Math.min(760, Math.round(val)));
}

export function clampOfflineCacheMaxMB(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return DEFAULT_PREFS.offlineCacheMaxMB;
  return Math.max(20, Math.min(500, Math.round(val / 10) * 10));
}

export function clampSplitPaneWidthPct(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return DEFAULT_PREFS.splitPaneWidthPct;
  return Math.max(28, Math.min(70, Math.round(val)));
}

export function clampMobileSplitHeightPct(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return DEFAULT_PREFS.mobileSplitHeightPct;
  return Math.max(25, Math.min(72, Math.round(val)));
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function normalizeSubredditName(raw: string): string | null {
  const cleaned = raw.trim().replace(/^\/?r\//i, '').replace(/\/+$/, '').trim();
  if (!cleaned || !/^[A-Za-z0-9_]{2,21}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function loadPreferences(): UserPreferences {
  const raw = safeGetItem(PREFS_KEY);
  if (!raw) return { ...DEFAULT_PREFS, followedSubreddits: [...DEFAULT_PREFS.followedSubreddits] };
  try {
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const subs = Array.isArray(parsed.followedSubreddits)
      ? parsed.followedSubreddits
          .map((s) => (typeof s === 'string' ? normalizeSubredditName(s) : null))
          .filter((s): s is string => s !== null)
      : [...DEFAULT_PREFS.followedSubreddits];
    return {
      followedSubreddits: Array.from(new Set(subs)),
      theme: parsed.theme ?? DEFAULT_PREFS.theme,
      density: parsed.density ?? DEFAULT_PREFS.density,
      imageMaxHeight: clampImageHeight(parsed.imageMaxHeight),
      muteAll: parsed.muteAll !== undefined ? Boolean(parsed.muteAll) : DEFAULT_PREFS.muteAll,
      autoPlayVideos:
        parsed.autoPlayVideos !== undefined
          ? Boolean(parsed.autoPlayVideos)
          : DEFAULT_PREFS.autoPlayVideos,
      showVideoTimeline:
        parsed.showVideoTimeline !== undefined
          ? Boolean(parsed.showVideoTimeline)
          : DEFAULT_PREFS.showVideoTimeline,
      hideAutoMod: Boolean(parsed.hideAutoMod),
      hideNsfw: Boolean(parsed.hideNsfw),
      offlineMode: Boolean(parsed.offlineMode),
      offlineCacheMaxMB: clampOfflineCacheMaxMB(parsed.offlineCacheMaxMB),
      splitPaneWidthPct: clampSplitPaneWidthPct(parsed.splitPaneWidthPct),
      mobileSplitHeightPct: clampMobileSplitHeightPct(parsed.mobileSplitHeightPct),
      motion:
        parsed.motion === 'smooth' || parsed.motion === 'bouncy' || parsed.motion === 'off'
          ? parsed.motion
          : DEFAULT_PREFS.motion,
    };
  } catch {
    return { ...DEFAULT_PREFS, followedSubreddits: [...DEFAULT_PREFS.followedSubreddits] };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  safeSetItem(PREFS_KEY, JSON.stringify(prefs));
}

export function loadReadPostIds(): Set<string> {
  const raw = safeGetItem(READ_POSTS_KEY);
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function markPostRead(postId: string, existing?: Set<string>): Set<string> {
  const set = existing ? new Set(existing) : loadReadPostIds();
  set.add(postId);
  const arr = Array.from(set);
  const trimmed = arr.length > MAX_READ_POSTS ? arr.slice(arr.length - MAX_READ_POSTS) : arr;
  safeSetItem(READ_POSTS_KEY, JSON.stringify(trimmed));
  return new Set(trimmed);
}

export function loadScrollBookmarks(): Record<string, ScrollBookmark> {
  const raw = safeGetItem(SCROLL_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ScrollBookmark>) : {};
  } catch {
    return {};
  }
}

export function saveScrollBookmark(feedKey: string, bookmark: ScrollBookmark): void {
  const all = loadScrollBookmarks();
  all[feedKey] = bookmark;
  // Keep at most 40 feed bookmarks (most recent)
  const entries = Object.entries(all).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 40);
  safeSetItem(SCROLL_KEY, JSON.stringify(Object.fromEntries(entries)));
}

export function exportSettingsJson(prefs: UserPreferences): string {
  return JSON.stringify(
    {
      app: 'reddittor',
      version: 1,
      exportedAt: new Date().toISOString(),
      preferences: prefs,
    },
    null,
    2
  );
}

export function importSettingsJson(jsonText: string): UserPreferences | null {
  try {
    const parsed = JSON.parse(jsonText) as { preferences?: Partial<UserPreferences> } | Partial<UserPreferences>;
    const source = 'preferences' in parsed && parsed.preferences ? parsed.preferences : (parsed as Partial<UserPreferences>);
    if (!Array.isArray(source.followedSubreddits)) return null;
    const subs = source.followedSubreddits
      .map((s) => (typeof s === 'string' ? normalizeSubredditName(s) : null))
      .filter((s): s is string => s !== null);
    return {
      followedSubreddits: Array.from(new Set(subs)),
      theme: source.theme ?? DEFAULT_PREFS.theme,
      density: source.density ?? DEFAULT_PREFS.density,
      imageMaxHeight: clampImageHeight(source.imageMaxHeight),
      muteAll: source.muteAll !== undefined ? Boolean(source.muteAll) : DEFAULT_PREFS.muteAll,
      autoPlayVideos:
        source.autoPlayVideos !== undefined
          ? Boolean(source.autoPlayVideos)
          : DEFAULT_PREFS.autoPlayVideos,
      showVideoTimeline:
        source.showVideoTimeline !== undefined
          ? Boolean(source.showVideoTimeline)
          : DEFAULT_PREFS.showVideoTimeline,
      hideAutoMod: Boolean(source.hideAutoMod),
      hideNsfw: Boolean(source.hideNsfw),
      offlineMode: Boolean(source.offlineMode),
      offlineCacheMaxMB: clampOfflineCacheMaxMB(source.offlineCacheMaxMB),
      splitPaneWidthPct: clampSplitPaneWidthPct(source.splitPaneWidthPct),
      mobileSplitHeightPct: clampMobileSplitHeightPct(source.mobileSplitHeightPct),
      motion:
        source.motion === 'smooth' || source.motion === 'bouncy' || source.motion === 'off'
          ? source.motion
          : DEFAULT_PREFS.motion,
    };
  } catch {
    return null;
  }
}

/**
 * Parse a user-pasted subreddit list from plain text (newline, comma, space, or `+` separated),
 * Reddit URLs (e.g. `https://www.reddit.com/r/apple+ios/`), or JSON backup.
 */
export function parseSubredditListInput(rawText: string): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Try JSON format first
  const fromJson = importSettingsJson(trimmed);
  if (fromJson && fromJson.followedSubreddits.length > 0) {
    return fromJson.followedSubreddits;
  }

  // Extract from reddit.com/r/... URLs or plain tokens separated by whitespace, commas, or '+'
  const cleaned = trimmed.replace(/https?:\/\/(?:www\.|old\.)?reddit\.com\/r\//gi, '');
  const tokens = cleaned.split(/[\s,+;]+/);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    const firstSegment = token.replace(/^\/?r\//i, '').split('/')[0] ?? '';
    const normalized = normalizeSubredditName(firstSegment);
    if (normalized && !seen.has(normalized.toLowerCase())) {
      seen.add(normalized.toLowerCase());
      result.push(normalized);
    }
  }

  return result;
}

export function loadSavedPosts(): Post[] {
  const raw = safeGetItem(SAVED_POSTS_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as Post[]) : [];
  } catch {
    return [];
  }
}

export function toggleSavedPost(post: Post, existing?: Post[]): Post[] {
  const list = existing ? [...existing] : loadSavedPosts();
  const idx = list.findIndex((p) => p.id === post.id);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.unshift(post);
  }
  const trimmed = list.slice(0, MAX_SAVED_POSTS);
  safeSetItem(SAVED_POSTS_KEY, JSON.stringify(trimmed));
  return trimmed;
}

export function loadRecentSubreddits(): string[] {
  const raw = safeGetItem(RECENT_SUBS_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.map((s) => (typeof s === 'string' ? normalizeSubredditName(s) : null)).filter((s): s is string => s !== null)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentSubreddit(sub: string, existing?: string[]): string[] {
  const normalized = normalizeSubredditName(sub);
  if (!normalized) return existing ?? loadRecentSubreddits();
  const list = (existing ?? loadRecentSubreddits()).filter(
    (s) => s.toLowerCase() !== normalized.toLowerCase()
  );
  const next = [normalized, ...list].slice(0, MAX_RECENT_SUBS);
  safeSetItem(RECENT_SUBS_KEY, JSON.stringify(next));
  return next;
}
