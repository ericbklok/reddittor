import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFeedPage, prefetchThread, searchPosts, type FeedTarget } from '../fetcher';
import {
  clearOfflineCache,
  enforceCacheLimit,
  getAllCachedPosts,
  getFeedFromCache,
  getOfflineStats,
  saveFeedToCache,
  type OfflineCacheStats,
} from '../offlineCache';
import { downloadFeedForOffline, type OfflineDownloadProgress } from '../offlineDownloader';
import {
  clampMobileSplitHeightPct,
  clampSplitPaneWidthPct,
  loadPreferences,
  loadReadPostIds,
  loadRecentSubreddits,
  loadSavedPosts,
  markPostRead,
  recordRecentSubreddit,
  savePreferences,
  toggleSavedPost,
} from '../storage';
import type { FeedSort, Post, UserPreferences } from '../types';
import { createBootstrapPost, extractPostFromHref, type RedditPostLinkRef } from '../utils/links';
import { FeedView } from './FeedView';
import { JumpBarModal } from './JumpBarModal';
import { Lightbox } from './Lightbox';
import { SubredditSidebar } from './SubredditSidebar';
import { ThreadView } from './ThreadView';

interface CachedFeed {
  posts: Post[];
  nextPageUrl: string | null;
  diagnostic?: string;
}

interface FeedHistoryEntry {
  feed: string;
  sort: FeedSort;
  searchQuery: string;
}

interface LightboxState {
  images: string[];
  index: number;
  title: string;
}

export interface AppProps {
  onViewOriginalReddit: () => void;
}

const EMPTY_OFFLINE_STATS: OfflineCacheStats = {
  totalBytes: 0,
  feedCount: 0,
  threadCount: 0,
  mediaCount: 0,
  cachedThreadIds: new Set(),
};

function resolveTheme(mode: UserPreferences['theme']): Exclude<UserPreferences['theme'], 'auto'> {
  if (mode === 'auto') {
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return mode;
}

export function App({ onViewOriginalReddit }: AppProps) {
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [readPostIds, setReadPostIds] = useState<Set<string>>(() => loadReadPostIds());
  const [savedPosts, setSavedPosts] = useState<Post[]>(() => loadSavedPosts());
  const [recentSubreddits, setRecentSubreddits] = useState<string[]>(() => loadRecentSubreddits());

  const [selectedFeed, setSelectedFeed] = useState<string>(() => {
    const postRef = extractPostFromHref(window.location.href);
    if (postRef && postRef.subreddit) {
      return postRef.subreddit;
    }
    const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_]+)/i);
    if (match && match[1] && match[1].toLowerCase() !== 'popular' && match[1].toLowerCase() !== 'all') {
      return match[1];
    }
    return '__HOME__';
  });

  const [sort, setSort] = useState<FeedSort>('hot');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedHistory, setFeedHistory] = useState<FeedHistoryEntry[]>([]);
  const [hideRead, setHideRead] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [jumpBarOpen, setJumpBarOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(() => {
    const postRef = extractPostFromHref(window.location.href);
    return postRef ? createBootstrapPost(postRef) : null;
  });
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Resizable split-pane state (left/right on >= 680px, top/bottom on portrait mobile < 680px)
  const mainRef = useRef<HTMLElement>(null);
  const [splitWidthPct, setSplitWidthPct] = useState<number>(() => prefs.splitPaneWidthPct);
  const [mobileSplitHeightPct, setMobileSplitHeightPct] = useState<number>(() => prefs.mobileSplitHeightPct);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const splitWidthRef = useRef<number>(splitWidthPct);
  splitWidthRef.current = splitWidthPct;
  const mobileSplitHeightRef = useRef<number>(mobileSplitHeightPct);
  mobileSplitHeightRef.current = mobileSplitHeightPct;
  const closedThreadForKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setSplitWidthPct(prefs.splitPaneWidthPct);
  }, [prefs.splitPaneWidthPct]);

  useEffect(() => {
    setMobileSplitHeightPct(prefs.mobileSplitHeightPct);
  }, [prefs.mobileSplitHeightPct]);

  const [feedCache, setFeedCache] = useState<Record<string, CachedFeed>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Offline Mode state
  const [isBrowserOffline, setIsBrowserOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [offlineStats, setOfflineStats] = useState<OfflineCacheStats>(EMPTY_OFFLINE_STATS);
  const [offlineLibraryPosts, setOfflineLibraryPosts] = useState<Post[]>([]);
  const [downloadProgress, setDownloadProgress] = useState<OfflineDownloadProgress | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const refreshOfflineState = async () => {
    const [stats, cachedPosts] = await Promise.all([getOfflineStats(), getAllCachedPosts()]);
    setOfflineStats(stats);
    setOfflineLibraryPosts(cachedPosts);
  };

  useEffect(() => {
    void refreshOfflineState();
    const onOnline = () => setIsBrowserOffline(false);
    const onOffline = () => setIsBrowserOffline(true);
    const onPopState = () => {
      const postRef = extractPostFromHref(window.location.href);
      if (postRef) {
        if (postRef.subreddit) setSelectedFeed(postRef.subreddit);
        setSelectedPost(createBootstrapPost(postRef));
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const effectiveOffline = prefs.offlineMode || isBrowserOffline;
  const isSavedFeed = selectedFeed === '__SAVED__';
  const isOfflineLibrary = selectedFeed === '__OFFLINE__';
  const currentSubreddit =
    selectedFeed !== '__HOME__' &&
    selectedFeed !== '__ALL__' &&
    selectedFeed !== '__SAVED__' &&
    selectedFeed !== '__OFFLINE__'
      ? selectedFeed
      : null;

  const isCurrentSubFollowed = Boolean(
    currentSubreddit &&
      prefs.followedSubreddits.some((s) => s.toLowerCase() === currentSubreddit.toLowerCase())
  );

  const savedPostIds = useMemo(() => new Set(savedPosts.map((p) => p.id)), [savedPosts]);

  const feedKey = searchQuery
    ? `${selectedFeed}:search:${searchQuery}`
    : `${selectedFeed}:${sort}`;

  const currentFeed: CachedFeed = isSavedFeed
    ? { posts: savedPosts, nextPageUrl: null }
    : isOfflineLibrary
    ? { posts: offlineLibraryPosts, nextPageUrl: null }
    : feedCache[feedKey] ?? { posts: [], nextPageUrl: null };

  const feedTarget: FeedTarget = useMemo(() => {
    if (selectedFeed === '__HOME__') return { kind: 'home' };
    if (selectedFeed === '__ALL__') return { kind: 'all_followed', subreddits: prefs.followedSubreddits };
    return { kind: 'subreddit', subreddit: selectedFeed };
  }, [selectedFeed, prefs.followedSubreddits]);

  const targetSignature =
    feedTarget.kind === 'home'
      ? '__HOME__'
      : feedTarget.kind === 'subreddit'
      ? feedTarget.subreddit
      : feedTarget.subreddits.join('+');

  const feedTitle = searchQuery
    ? `Search: "${searchQuery}"`
    : selectedFeed === '__HOME__'
    ? 'My Home'
    : selectedFeed === '__ALL__'
    ? 'All Followed'
    : selectedFeed === '__SAVED__'
    ? 'Saved Posts'
    : selectedFeed === '__OFFLINE__'
    ? 'Offline Library'
    : `r/${selectedFeed}`;

  const loadFeed = async (forceRefresh = false) => {
    if (isSavedFeed) {
      setLoading(false);
      setError(null);
      return;
    }

    if (isOfflineLibrary) {
      setLoading(false);
      setError(null);
      await refreshOfflineState();
      return;
    }

    if (!forceRefresh && feedCache[feedKey] && feedCache[feedKey].posts.length > 0) {
      setError(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    if (effectiveOffline) {
      try {
        const cached = await getFeedFromCache(feedKey);
        if (controller.signal.aborted) return;
        if (cached && cached.posts.length > 0) {
          setFeedCache((prev) => ({
            ...prev,
            [feedKey]: {
              posts: cached.posts,
              nextPageUrl: null,
            },
          }));
        } else {
          setError('This feed is not cached offline yet. Open Offline Library in the sidebar to view downloaded posts.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
      return;
    }

    try {
      const page = searchQuery
        ? await searchPosts(searchQuery, currentSubreddit ?? undefined, null, controller.signal)
        : await fetchFeedPage(feedTarget, sort, null, controller.signal);
      if (controller.signal.aborted) return;
      setFeedCache((prev) => ({
        ...prev,
        [feedKey]: {
          posts: page.posts,
          nextPageUrl: page.nextPageUrl,
          diagnostic: page.diagnostic,
        },
      }));
      if (page.posts.length > 0) {
        void saveFeedToCache(feedKey, feedTitle, page.posts, prefs.offlineCacheMaxMB).then(() => {
          void refreshOfflineState();
        });
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      // Graceful fallback to offline cache if network failed
      const cached = await getFeedFromCache(feedKey);
      if (controller.signal.aborted) return;
      if (cached && cached.posts.length > 0) {
        setFeedCache((prev) => ({
          ...prev,
          [feedKey]: {
            posts: cached.posts,
            nextPageUrl: null,
          },
        }));
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load posts.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeed(false);
    return () => abortRef.current?.abort();
  }, [feedKey, targetSignature, isSavedFeed, isOfflineLibrary, effectiveOffline]);

  const handleLoadMore = async () => {
    if (isSavedFeed || isOfflineLibrary || effectiveOffline || !currentFeed.nextPageUrl || loadingMore || loading) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = searchQuery
        ? await searchPosts(searchQuery, currentSubreddit ?? undefined, currentFeed.nextPageUrl)
        : await fetchFeedPage(feedTarget, sort, currentFeed.nextPageUrl);
      setFeedCache((prev) => {
        const existing = prev[feedKey] ?? { posts: [], nextPageUrl: null };
        const seen = new Set(existing.posts.map((p) => p.id));
        const newPosts = page.posts.filter((p) => !seen.has(p.id));
        const mergedPosts = [...existing.posts, ...newPosts];
        if (newPosts.length > 0) {
          void saveFeedToCache(feedKey, feedTitle, mergedPosts, prefs.offlineCacheMaxMB).then(() => {
            void refreshOfflineState();
          });
        }
        return {
          ...prev,
          [feedKey]: {
            posts: mergedPosts,
            nextPageUrl: newPosts.length > 0 ? page.nextPageUrl : null,
          },
        };
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load more posts.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUpdatePrefs = (next: UserPreferences) => {
    const cacheShrank = next.offlineCacheMaxMB < prefs.offlineCacheMaxMB;
    setPrefs(next);
    savePreferences(next);
    if (cacheShrank) {
      void enforceCacheLimit(next.offlineCacheMaxMB).then(() => {
        void refreshOfflineState();
      });
    }
  };

  const handleDownloadCurrentFeed = () => {
    if (currentFeed.posts.length === 0 || effectiveOffline) return;
    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    void downloadFeedForOffline({
      feedKey,
      feedTitle,
      posts: currentFeed.posts,
      maxMB: prefs.offlineCacheMaxMB,
      signal: controller.signal,
      onProgress: (progress) => {
        setDownloadProgress(progress);
      },
    }).finally(() => {
      void refreshOfflineState();
    });
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
  };

  const handleClearOfflineCache = () => {
    downloadAbortRef.current?.abort();
    setDownloadProgress(null);
    void clearOfflineCache().then(() => {
      void refreshOfflineState();
    });
  };

  const navigateToFeed = (nextFeed: string, pushHistory = true) => {
    if (nextFeed.toLowerCase() === selectedFeed.toLowerCase() && !searchQuery) {
      return;
    }
    if (pushHistory) {
      setFeedHistory((prev) => [...prev.slice(-19), { feed: selectedFeed, sort, searchQuery }]);
    }
    setSelectedFeed(nextFeed);
    setSearchQuery('');
    if (nextFeed !== '__HOME__' && sort === 'best') {
      setSort('hot');
    }
    if (
      nextFeed !== '__HOME__' &&
      nextFeed !== '__ALL__' &&
      nextFeed !== '__SAVED__' &&
      nextFeed !== '__OFFLINE__'
    ) {
      setRecentSubreddits((prev) => recordRecentSubreddit(nextFeed, prev));
    }
    closedThreadForKeyRef.current = null;
    setSelectedPost(null);
  };

  const handleGoBack = () => {
    if (feedHistory.length === 0) return;
    const prevEntry = feedHistory[feedHistory.length - 1];
    setFeedHistory((prev) => prev.slice(0, -1));
    setSelectedFeed(prevEntry.feed);
    setSort(prevEntry.sort);
    setSearchQuery(prevEntry.searchQuery);
    closedThreadForKeyRef.current = null;
    setSelectedPost(null);
  };

  const handleAddSubreddit = (sub: string) => {
    if (!prefs.followedSubreddits.some((s) => s.toLowerCase() === sub.toLowerCase())) {
      handleUpdatePrefs({
        ...prefs,
        followedSubreddits: [...prefs.followedSubreddits, sub],
      });
    }
    navigateToFeed(sub);
  };

  const handleRemoveSubreddit = (sub: string) => {
    handleUpdatePrefs({
      ...prefs,
      followedSubreddits: prefs.followedSubreddits.filter((s) => s.toLowerCase() !== sub.toLowerCase()),
    });
    if (selectedFeed.toLowerCase() === sub.toLowerCase()) {
      navigateToFeed('__HOME__', false);
    }
  };

  const handleToggleFollowCurrentSub = () => {
    if (!currentSubreddit) return;
    if (isCurrentSubFollowed) {
      handleUpdatePrefs({
        ...prefs,
        followedSubreddits: prefs.followedSubreddits.filter(
          (s) => s.toLowerCase() !== currentSubreddit.toLowerCase()
        ),
      });
    } else {
      handleUpdatePrefs({
        ...prefs,
        followedSubreddits: [...prefs.followedSubreddits, currentSubreddit],
      });
    }
  };

  // Auto-load the first post's comments by default whenever a feed has posts (unless user explicitly closed comments)
  useEffect(() => {
    if (selectedPost || currentFeed.posts.length === 0) return;
    if (closedThreadForKeyRef.current === feedKey) return;
    setSelectedPost(currentFeed.posts[0]);
  }, [feedKey, currentFeed.posts.length, Boolean(selectedPost)]);

  // Prefetch the next 2 posts' threads ahead in memory so switching posts opens comments instantly
  useEffect(() => {
    if (effectiveOffline || currentFeed.posts.length === 0) return;
    const idx = selectedPost
      ? currentFeed.posts.findIndex((p) => p.id === selectedPost.id)
      : -1;
    const start = idx >= 0 ? idx + 1 : 0;
    const toPrefetch = currentFeed.posts.slice(start, start + 2);
    if (toPrefetch.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const nextPost of toPrefetch) {
        prefetchThread(nextPost, 'best');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [selectedPost?.id, feedKey, currentFeed.posts.length, effectiveOffline]);

  const handleSelectPost = (post: Post) => {
    closedThreadForKeyRef.current = null;
    setSelectedPost(post);
    setReadPostIds((prev) => markPostRead(post.id, prev));
  };

  const handleOpenPostLink = (ref: RedditPostLinkRef) => {
    closedThreadForKeyRef.current = null;
    const bootstrap = createBootstrapPost(ref);
    setSelectedPost(bootstrap);
    setReadPostIds((prev) => markPostRead(bootstrap.id, prev));
  };

  const handleToggleSavePost = (post: Post) => {
    setSavedPosts((prev) => toggleSavedPost(post, prev));
  };

  const handleToggleMuteAll = () => {
    handleUpdatePrefs({ ...prefs, muteAll: !prefs.muteAll });
  };

  const handleResizerPointerDown = (e: PointerEvent) => {
    const target = e.currentTarget as HTMLElement | null;
    if (!target || !mainRef.current) return;
    e.preventDefault();
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    setIsResizingSplit(true);
  };

  const handleResizerPointerMove = (e: PointerEvent) => {
    if (!isResizingSplit || !mainRef.current) return;
    const rect = mainRef.current.getBoundingClientRect();
    if (window.innerWidth < 680) {
      if (rect.height <= 0) return;
      const rawPct = ((e.clientY - rect.top) / rect.height) * 100;
      setMobileSplitHeightPct(clampMobileSplitHeightPct(rawPct));
    } else {
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitWidthPct(clampSplitPaneWidthPct(rawPct));
    }
  };

  const handleResizerPointerUp = (e: PointerEvent) => {
    if (!isResizingSplit) return;
    const target = e.currentTarget as HTMLElement | null;
    try {
      target?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsResizingSplit(false);
    if (window.innerWidth < 680) {
      handleUpdatePrefs({ ...prefs, mobileSplitHeightPct: mobileSplitHeightRef.current });
    } else {
      handleUpdatePrefs({ ...prefs, splitPaneWidthPct: splitWidthRef.current });
    }
  };

  const handleResizerDoubleClick = () => {
    if (window.innerWidth < 680) {
      setMobileSplitHeightPct(46);
      handleUpdatePrefs({ ...prefs, mobileSplitHeightPct: 46 });
    } else {
      setSplitWidthPct(46);
      handleUpdatePrefs({ ...prefs, splitPaneWidthPct: 46 });
    }
  };

  const resolvedTheme = resolveTheme(prefs.theme);

  // Lock outer html/body scroll when split-pane mode is active so iOS Safari outer rubber-band
  // never steals touch gestures from inner feed/thread scroll containers.
  useEffect(() => {
    const root = document.documentElement;
    if (selectedPost) {
      root.setAttribute('data-rd-split-lock', '1');
    } else {
      root.removeAttribute('data-rd-split-lock');
    }
    return () => root.removeAttribute('data-rd-split-lock');
  }, [Boolean(selectedPost)]);

  // Sync Safari's status bar / notch / Dynamic Island color with the active theme's top header
  useEffect(() => {
    const palette: Record<
      Exclude<UserPreferences['theme'], 'auto'>,
      { themeColor: string; pageBg: string; scheme: 'light' | 'dark' }
    > = {
      dark: { themeColor: '#171a21', pageBg: '#0f1115', scheme: 'dark' },
      light: { themeColor: '#ffffff', pageBg: '#f4f5f7', scheme: 'light' },
      amoled: { themeColor: '#0a0a0c', pageBg: '#000000', scheme: 'dark' },
      polished3d: { themeColor: '#141925', pageBg: '#0a0d14', scheme: 'dark' },
      cartoon: { themeColor: '#ffe699', pageBg: '#fff5d6', scheme: 'light' },
      synthwave: { themeColor: '#180d33', pageBg: '#0d071c', scheme: 'dark' },
      paper: { themeColor: '#f8f2e4', pageBg: '#efe7d6', scheme: 'light' },
      ocean3d: { themeColor: '#0b2033', pageBg: '#061523', scheme: 'dark' },
    };
    const { themeColor, pageBg, scheme } = palette[resolvedTheme] ?? palette.dark;

    document.documentElement.style.backgroundColor = themeColor;
    document.documentElement.style.colorScheme = scheme;
    if (document.body) {
      document.body.style.backgroundColor = pageBg;
    }

    const head = document.head || document.documentElement;
    if (head) {
      document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = themeColor;
      head.appendChild(meta);
    }
  }, [resolvedTheme]);

  return (
    <div
      class={`rd-app${selectedPost ? ' has-thread' : ''}${isResizingSplit ? ' is-resizing' : ''}`}
      data-theme={resolvedTheme}
      data-motion={prefs.motion}
      style={`--card-img-max-h: ${prefs.imageMaxHeight}px; --feed-pane-width: ${splitWidthPct}%; --mobile-feed-height: ${mobileSplitHeightPct}%;`}
    >
      <SubredditSidebar
        isOpen={sidebarOpen}
        selectedFeed={selectedFeed}
        savedCount={savedPosts.length}
        offlineStats={offlineStats}
        downloadProgress={downloadProgress}
        canDownloadCurrentFeed={!effectiveOffline && !isOfflineLibrary && currentFeed.posts.length > 0}
        prefs={prefs}
        onSelectFeed={(f) => navigateToFeed(f)}
        onAddSubreddit={handleAddSubreddit}
        onRemoveSubreddit={handleRemoveSubreddit}
        onUpdatePrefs={handleUpdatePrefs}
        onDownloadCurrentFeed={handleDownloadCurrentFeed}
        onCancelDownload={handleCancelDownload}
        onClearOfflineCache={handleClearOfflineCache}
        onCloseMobile={() => setSidebarOpen(false)}
        onViewOriginalReddit={onViewOriginalReddit}
      />

      <main ref={mainRef} class={`rd-main${selectedPost ? ' has-thread' : ''}`}>
        <FeedView
          feedKey={feedKey}
          title={feedTitle}
          isHomeFeed={selectedFeed === '__HOME__'}
          isSavedFeed={isSavedFeed}
          isOfflineLibrary={isOfflineLibrary}
          hasThread={Boolean(selectedPost)}
          currentSubreddit={currentSubreddit}
          isCurrentSubFollowed={isCurrentSubFollowed}
          canGoBack={feedHistory.length > 0}
          posts={currentFeed.posts}
          sort={sort}
          density={prefs.density}
          muteAll={prefs.muteAll}
          autoPlayVideos={prefs.autoPlayVideos}
          showVideoTimeline={prefs.showVideoTimeline}
          offlineMode={prefs.offlineMode}
          isBrowserOffline={isBrowserOffline}
          cachedThreadIds={offlineStats.cachedThreadIds}
          downloadProgress={downloadProgress}
          hideRead={hideRead}
          searchQuery={searchQuery}
          selectedPostId={selectedPost?.id ?? null}
          readPostIds={readPostIds}
          savedPostIds={savedPostIds}
          loading={loading}
          loadingMore={loadingMore}
          error={error}
          diagnostic={currentFeed.diagnostic}
          hasMore={Boolean(currentFeed.nextPageUrl)}
          onOpenSidebar={() => setSidebarOpen(true)}
          onGoBack={handleGoBack}
          onOpenJumpBar={() => setJumpBarOpen(true)}
          onToggleFollowCurrentSub={handleToggleFollowCurrentSub}
          onToggleMuteAll={handleToggleMuteAll}
          onToggleHideRead={() => setHideRead((v) => !v)}
          onDisableOfflineMode={() => handleUpdatePrefs({ ...prefs, offlineMode: false })}
          onCancelDownload={handleCancelDownload}
          onSearchSubmit={(q) => setSearchQuery(q)}
          onChangeSort={(s) => setSort(s)}
          onSelectPost={handleSelectPost}
          onToggleSavePost={handleToggleSavePost}
          onNavigateSubreddit={(sub) => navigateToFeed(sub)}
          onOpenLightbox={(images, index, title) => setLightbox({ images, index, title })}
          onRefresh={() => void loadFeed(true)}
          onLoadMore={() => void handleLoadMore()}
        />

        {selectedPost && (
          <div
            class={`rd-split-resizer${isResizingSplit ? ' dragging' : ''}`}
            role="separator"
            aria-label="Drag to resize feed and comments (double-tap to reset)"
            title="Drag to resize (double-tap to reset)"
            onPointerDown={handleResizerPointerDown}
            onPointerMove={handleResizerPointerMove}
            onPointerUp={handleResizerPointerUp}
            onPointerCancel={handleResizerPointerUp}
            onDblClick={handleResizerDoubleClick}
          />
        )}

        <ThreadView
          post={selectedPost}
          hideAutoMod={prefs.hideAutoMod}
          muteAll={prefs.muteAll}
          showVideoTimeline={prefs.showVideoTimeline}
          offlineMode={effectiveOffline}
          offlineCacheMaxMB={prefs.offlineCacheMaxMB}
          isSaved={Boolean(selectedPost && savedPostIds.has(selectedPost.id))}
          onToggleMuteAll={handleToggleMuteAll}
          onToggleSavePost={handleToggleSavePost}
          onNavigateSubreddit={(sub) => navigateToFeed(sub)}
          onOpenPostLink={handleOpenPostLink}
          onOpenLightbox={(images, index, title) => setLightbox({ images, index, title })}
          onCacheUpdated={() => void refreshOfflineState()}
          onClose={() => {
            closedThreadForKeyRef.current = feedKey;
            setSelectedPost(null);
          }}
        />
      </main>

      {jumpBarOpen && (
        <JumpBarModal
          followedSubreddits={prefs.followedSubreddits}
          recentSubreddits={recentSubreddits}
          savedCount={savedPosts.length}
          onJump={(f) => navigateToFeed(f)}
          onClose={() => setJumpBarOpen(false)}
        />
      )}

      {lightbox && (
        <Lightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          title={lightbox.title}
          offlineMode={effectiveOffline}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
