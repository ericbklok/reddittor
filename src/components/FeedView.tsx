import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { prefetchThread, prefetchThreadNow } from '../fetcher';
import type { OfflineDownloadProgress } from '../offlineDownloader';
import { loadScrollBookmarks, saveScrollBookmark } from '../storage';
import type { DensityMode, FeedSort, Post } from '../types';
import { formatRelativeTime, formatScore } from '../utils/format';
import { isExternalLinkPost, parseExternalVideoEmbed } from '../utils/embeds';
import { sharePostLink } from '../utils/share';
import { notifyScrollActivity } from '../utils/touch';
import { ExternalEmbed, ExternalLinkCard } from './ExternalEmbed';
import { GalleryCarousel } from './GalleryCarousel';
import { MediaPlayer } from './MediaPlayer';
import { OfflineImg } from './OfflineImg';

export interface FeedViewProps {
  feedKey: string;
  title: string;
  isHomeFeed: boolean;
  isSavedFeed: boolean;
  isOfflineLibrary: boolean;
  hasThread: boolean;
  currentSubreddit: string | null;
  isCurrentSubFollowed: boolean;
  canGoBack: boolean;
  posts: Post[];
  sort: FeedSort;
  density: DensityMode;
  muteAll: boolean;
  autoPlayVideos: boolean;
  showVideoTimeline: boolean;
  offlineMode: boolean;
  isBrowserOffline: boolean;
  cachedThreadIds: Set<string>;
  downloadProgress: OfflineDownloadProgress | null;
  hideRead: boolean;
  searchQuery: string;
  selectedPostId: string | null;
  readPostIds: Set<string>;
  savedPostIds: Set<string>;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  diagnostic?: string;
  hasMore: boolean;
  onOpenSidebar: () => void;
  onGoBack: () => void;
  onOpenJumpBar: () => void;
  onToggleFollowCurrentSub: () => void;
  onToggleMuteAll: () => void;
  onToggleAutoPlay: () => void;
  onToggleHideRead: () => void;
  onDisableOfflineMode: () => void;
  onCancelDownload: () => void;
  onSearchSubmit: (query: string) => void;
  onChangeSort: (sort: FeedSort) => void;
  onSelectPost: (post: Post) => void;
  onToggleSavePost: (post: Post) => void;
  onNavigateSubreddit: (subreddit: string) => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
}

const SUB_SORT_OPTIONS: Array<{ value: FeedSort; label: string }> = [
  { value: 'hot', label: 'Hot' },
  { value: 'top_day', label: 'Top Today' },
  { value: 'top_week', label: 'Top Week' },
  { value: 'top_month', label: 'Top Month' },
  { value: 'top_year', label: 'Top Year' },
  { value: 'top_all', label: 'Top All' },
  { value: 'new', label: 'New' },
  { value: 'rising', label: 'Rising' },
];

const HOME_SORT_OPTIONS: Array<{ value: FeedSort; label: string }> = [
  { value: 'best', label: 'Best' },
  { value: 'hot', label: 'Hot' },
  { value: 'top_day', label: 'Top Today' },
  { value: 'top_week', label: 'Top Week' },
  { value: 'top_month', label: 'Top Month' },
  { value: 'top_year', label: 'Top Year' },
  { value: 'top_all', label: 'Top All' },
  { value: 'new', label: 'New' },
  { value: 'rising', label: 'Rising' },
];

export function FeedView({
  feedKey,
  title,
  isHomeFeed,
  isSavedFeed,
  isOfflineLibrary,
  hasThread,
  currentSubreddit,
  isCurrentSubFollowed,
  canGoBack,
  posts,
  sort,
  density,
  muteAll,
  autoPlayVideos,
  showVideoTimeline,
  offlineMode,
  isBrowserOffline,
  cachedThreadIds,
  downloadProgress,
  hideRead,
  searchQuery,
  selectedPostId,
  readPostIds,
  savedPostIds,
  loading,
  loadingMore,
  error,
  diagnostic,
  hasMore,
  onOpenSidebar,
  onGoBack,
  onOpenJumpBar,
  onToggleFollowCurrentSub,
  onToggleMuteAll,
  onToggleAutoPlay,
  onToggleHideRead,
  onDisableOfflineMode,
  onCancelDownload,
  onSearchSubmit,
  onChangeSort,
  onSelectPost,
  onToggleSavePost,
  onNavigateSubreddit,
  onOpenLightbox,
  onRefresh,
  onLoadMore,
}: FeedViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const restoredForKey = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;
  const lastModeRef = useRef<boolean>(false);
  const clickAnchorRef = useRef<{ postId: string; viewportTop: number } | null>(null);
  const liveSplitAnchorRef = useRef<{ postId: string; viewportTop: number } | null>(null);
  const anchorRafRef = useRef<number | null>(null);

  const [showSearchBar, setShowSearchBar] = useState(Boolean(searchQuery));
  const [searchDraft, setSearchDraft] = useState(searchQuery);
  const [showQuickPill, setShowQuickPill] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const showSearchBarRef = useRef(showSearchBar);
  showSearchBarRef.current = showSearchBar;
  const scrollDirRef = useRef<{ lastY: number; accum: number }>({ lastY: 0, accum: 0 });

  const handleSharePost = async (e: MouseEvent, post: Post) => {
    e.stopPropagation();
    const res = await sharePostLink(post);
    if (res === 'copied') {
      setCopiedPostId(post.id);
      window.setTimeout(() => {
        setCopiedPostId((prev) => (prev === post.id ? null : prev));
      }, 1800);
    }
  };

  // In single-column mode (no thread open), we scroll `window` so iOS Safari auto-collapses
  // its toolbar and draws behind the Dynamic Island. Whenever a thread IS open (top/bottom on
  // portrait mobile or left/right on landscape/iPad), we use independent inner split scrolling.
  const isSplitPaneScroll = hasThread;

  useEffect(() => {
    setSearchDraft(searchQuery);
    if (!searchQuery) setShowSearchBar(false);
    setShowQuickPill(false);
    scrollDirRef.current = { lastY: isSplitPaneScroll ? (scrollRef.current?.scrollTop ?? 0) : window.scrollY, accum: 0 };
  }, [searchQuery, feedKey]);

  const updateToolbarVisibility = () => {
    // In split-pane mode, header stays naturally in-flow inside .rd-scroll — zero re-renders on scroll!
    if (isSplitPaneScroll) return;
    if (showSearchBarRef.current) {
      return;
    }
    const currentY = window.scrollY;
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const state = scrollDirRef.current;
    if (currentY <= 120) {
      state.lastY = Math.max(0, currentY);
      state.accum = 0;
      setShowQuickPill(false);
      return;
    }
    // Ignore iOS Safari bottom rubber-band bounce so toolbar doesn't flash at end of feed
    if (maxY > 0 && currentY >= maxY - 2) {
      state.lastY = currentY;
      return;
    }

    const delta = currentY - state.lastY;
    state.lastY = currentY;
    if (delta === 0) return;

    if ((delta > 0 && state.accum < 0) || (delta < 0 && state.accum > 0)) {
      state.accum = delta;
    } else {
      state.accum += delta;
    }

    if (state.accum >= 18) {
      setShowQuickPill(false);
      state.accum = 0;
    } else if (state.accum <= -14) {
      if (currentY > 220) {
        setShowQuickPill(true);
      }
      state.accum = 0;
    }
  };

  // Preload upcoming post images AND prefetch top 3 posts' comments on initial feed load
  const preloadedImgsRef = useRef<Set<string>>(new Set());
  const visiblePostsRef = useRef<Post[]>(posts);
  const offlineRef = useRef(offlineMode || isBrowserOffline);
  offlineRef.current = offlineMode || isBrowserOffline;

  useEffect(() => {
    if (offlineMode || isBrowserOffline || posts.length === 0) return;
    const seen = preloadedImgsRef.current;
    let queued = 0;
    for (const p of posts) {
      const url = p.mediaUrls[0] || p.videoPosterUrl;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      queued += 1;
      if (queued >= 12) break;
    }
    // Prefetch first 3 posts' comments (push in reverse so post[0] is at front of queue)
    const initialBatch = posts.slice(0, 3);
    for (let i = initialBatch.length - 1; i >= 0; i--) {
      prefetchThread(initialBatch[i], 'best');
    }
  }, [posts.length, feedKey, offlineMode, isBrowserOffline]);

  const prefetchAroundPostId = (topPostId?: string) => {
    if (offlineRef.current || !topPostId) return;
    const list = visiblePostsRef.current;
    const idx = list.findIndex((p) => p.id === topPostId);
    if (idx === -1) return;
    // Queue top visible post + next 2 below it (in reverse so current visible post fetches first)
    const slice = list.slice(idx, idx + 3);
    for (let i = slice.length - 1; i >= 0; i--) {
      prefetchThread(slice[i], 'best');
    }
  };

  const recordScrollPosition = () => {
    notifyScrollActivity();
    updateToolbarVisibility();
    const el = scrollRef.current;
    if (!el) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const cards = el.querySelectorAll<HTMLElement>('[data-post-id]');
      let topPostId: string | undefined;
      if (isSplitPaneScroll) {
        const elTop = el.getBoundingClientRect().top;
        for (const card of Array.from(cards)) {
          if (card.offsetTop + card.offsetHeight >= el.scrollTop + 8) {
            topPostId = card.dataset.postId;
            if (topPostId) {
              liveSplitAnchorRef.current = {
                postId: topPostId,
                viewportTop: card.getBoundingClientRect().top - elTop,
              };
            }
            break;
          }
        }
        saveScrollBookmark(feedKey, {
          scrollTop: el.scrollTop,
          topPostId,
          savedAt: Date.now(),
        });
      } else {
        for (const card of Array.from(cards)) {
          const rect = card.getBoundingClientRect();
          if (rect.bottom >= 100) {
            topPostId = card.dataset.postId;
            break;
          }
        }
        saveScrollBookmark(feedKey, {
          scrollTop: window.scrollY,
          topPostId,
          savedAt: Date.now(),
        });
      }
      prefetchAroundPostId(topPostId);
    }, 180);
  };

  // Listen to window scroll when in window-scroll mode
  useEffect(() => {
    if (isSplitPaneScroll) return;
    const onWinScroll = () => recordScrollPosition();
    window.addEventListener('scroll', onWinScroll, { passive: true });
    return () => window.removeEventListener('scroll', onWinScroll);
  }, [isSplitPaneScroll, feedKey]);

  const restoreSavedPosition = () => {
    const bookmarks = loadScrollBookmarks();
    const saved = bookmarks[feedKey];
    const el = scrollRef.current;
    if (!el || !saved) return;

    requestAnimationFrame(() => {
      const targetCard = saved.topPostId
        ? (el.querySelector(`[data-post-id="${CSS.escape(saved.topPostId)}"]`) as HTMLElement | null)
        : null;

      if (isSplitPaneScroll) {
        const nextY = targetCard ? targetCard.offsetTop : saved.scrollTop;
        el.scrollTop = nextY;
        scrollDirRef.current = { lastY: nextY, accum: 0 };
      } else if (targetCard) {
        const y = Math.max(0, targetCard.getBoundingClientRect().top + window.scrollY - 104);
        window.scrollTo(0, y);
        scrollDirRef.current = { lastY: y, accum: 0 };
      } else {
        window.scrollTo(0, saved.scrollTop);
        scrollDirRef.current = { lastY: saved.scrollTop, accum: 0 };
      }
      setShowQuickPill(false);
    });
  };

  // Restore saved scroll position once posts for this feedKey are loaded
  useEffect(() => {
    if (loading || posts.length === 0) return;
    if (restoredForKey.current === feedKey) return;
    restoredForKey.current = feedKey;
    restoreSavedPosition();
  }, [feedKey, loading, posts.length]);

  // Anchor the clicked post (or current visible post) at its exact visual Y position
  // in a single layout pass before paint when switching between single-column and split pane.
  useLayoutEffect(() => {
    if (lastModeRef.current === isSplitPaneScroll) return;
    lastModeRef.current = isSplitPaneScroll;
    setShowQuickPill(false);

    if (anchorRafRef.current !== null) {
      cancelAnimationFrame(anchorRafRef.current);
      anchorRafRef.current = null;
    }

    const el = scrollRef.current;
    if (!el || posts.length === 0) return;

    const anchor = isSplitPaneScroll
      ? clickAnchorRef.current ??
        (selectedPostId ? { postId: selectedPostId, viewportTop: 80 } : null)
      : liveSplitAnchorRef.current ??
        clickAnchorRef.current ??
        (selectedPostId ? { postId: selectedPostId, viewportTop: 80 } : null);

    if (!anchor) {
      restoreSavedPosition();
      return;
    }

    const applyAnchor = () => {
      const card = el.querySelector(
        `[data-post-id="${CSS.escape(anchor.postId)}"]`
      ) as HTMLElement | null;
      if (!card) return;

      if (isSplitPaneScroll) {
        const elRect = el.getBoundingClientRect();
        const maxTargetTop = Math.max(elRect.top + 8, elRect.bottom - 120);
        const minTargetTop = Math.min(elRect.top - card.offsetHeight + 80, elRect.top + 8);
        const targetTop = Math.max(minTargetTop, Math.min(anchor.viewportTop, maxTargetTop));
        const delta = card.getBoundingClientRect().top - targetTop;
        if (Math.abs(delta) > 0.5) {
          el.scrollTop = Math.max(0, el.scrollTop + delta);
        }
        scrollDirRef.current = { lastY: el.scrollTop, accum: 0 };
        liveSplitAnchorRef.current = { postId: anchor.postId, viewportTop: card.getBoundingClientRect().top };
      } else {
        const clampedTop = Math.max(-card.offsetHeight + 80, Math.min(anchor.viewportTop, window.innerHeight - 120));
        const nextY = Math.max(0, card.getBoundingClientRect().top + window.scrollY - clampedTop);
        window.scrollTo(0, nextY);
        scrollDirRef.current = { lastY: nextY, accum: 0 };
      }
    };

    // Apply synchronously before first paint (feed pane snaps in 1 layout pass with zero reflow loop)
    applyAnchor();
    anchorRafRef.current = requestAnimationFrame(() => {
      anchorRafRef.current = null;
      applyAnchor();
      clickAnchorRef.current = null;
    });

    return () => {
      if (anchorRafRef.current !== null) {
        cancelAnimationFrame(anchorRafRef.current);
        anchorRafRef.current = null;
      }
    };
  }, [isSplitPaneScroll]);

  // Infinite scroll: trigger onLoadMore smoothly 400px before bottom
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore || error) return;
    const root = isSplitPaneScroll ? scrollRef.current : null;
    if (isSplitPaneScroll && !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreRef.current();
        }
      },
      { root, rootMargin: '1600px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, error, posts.length, isSplitPaneScroll]);

  const handleScroll = () => {
    if (isSplitPaneScroll) {
      recordScrollPosition();
    }
  };

  const sortOptions = isHomeFeed ? HOME_SORT_OPTIONS : SUB_SORT_OPTIONS;
  const visiblePosts = hideRead && !isSavedFeed
    ? posts.filter((p) => !readPostIds.has(p.id) || p.id === selectedPostId)
    : posts;
  visiblePostsRef.current = visiblePosts;

  const handleSearchForm = (e: Event) => {
    e.preventDefault();
    onSearchSubmit(searchDraft.trim());
  };

  return (
    <section class="rd-feed-pane" aria-label="Post Feed">
      <div class="rd-scroll" ref={scrollRef} onScroll={handleScroll}>
        <div class="rd-feed-sticky-top">
          <header class="rd-header">
            <button type="button" class="rd-btn ghost" onClick={onOpenSidebar} aria-label="Open Subreddits">
              ☰
            </button>

            {canGoBack && (
              <button
                type="button"
                class="rd-btn sm"
                onClick={onGoBack}
                aria-label="Go back to previous feed"
                title="Back to previous feed"
              >
                ←
              </button>
            )}

            <button
              type="button"
              class="rd-header-title-btn"
              onClick={onOpenJumpBar}
              title="Quick jump to any subreddit"
            >
              {title} ▾
            </button>

            {currentSubreddit && (
              <button
                type="button"
                class={`rd-btn sm${isCurrentSubFollowed ? ' active' : ' primary'}`}
                onClick={onToggleFollowCurrentSub}
                title={isCurrentSubFollowed ? `Unfollow r/${currentSubreddit}` : `Follow r/${currentSubreddit}`}
              >
                {isCurrentSubFollowed ? '✓' : '+ Follow'}
              </button>
            )}

            {!isSavedFeed && (
              <button
                type="button"
                class={`rd-btn sm${showSearchBar || searchQuery ? ' active' : ''}`}
                onClick={() => {
                  if (showSearchBar && searchQuery) {
                    onSearchSubmit('');
                    setSearchDraft('');
                    setShowSearchBar(false);
                  } else {
                    setShowSearchBar((v) => !v);
                  }
                }}
                title="Search posts"
                aria-label="Search posts"
              >
                🔍
              </button>
            )}

            {!isSavedFeed && (
              <button
                type="button"
                class={`rd-btn sm${hideRead ? ' active' : ''}`}
                onClick={onToggleHideRead}
                title={hideRead ? 'Showing unread only (tap to show all)' : 'Hide already-read posts'}
                aria-label="Toggle hide read posts"
              >
                Hide read
              </button>
            )}

            <button
              type="button"
              class={`rd-btn sm${muteAll ? ' active' : ''}`}
              onClick={onToggleMuteAll}
              title={muteAll ? 'All videos muted (tap to unmute)' : 'Tap to mute all videos'}
              aria-label={muteAll ? 'Unmute all videos' : 'Mute all videos'}
            >
              {muteAll ? '🔇' : '🔊'}
            </button>

            {!isSavedFeed && (
              <button type="button" class="rd-btn sm" onClick={onRefresh} disabled={loading} title="Refresh feed">
                ↻
              </button>
            )}
          </header>

          {showSearchBar && !isSavedFeed && (
            <form
              onSubmit={handleSearchForm}
              style="display: flex; gap: 6px; padding: 8px 12px; background: var(--bg-elevated); border-bottom: 1px solid var(--border);"
            >
              <input
                type="search"
                class="rd-input"
                placeholder={currentSubreddit ? `Search in r/${currentSubreddit}…` : 'Search all of Reddit…'}
                value={searchDraft}
                onInput={(e) => setSearchDraft((e.target as HTMLInputElement).value)}
              />
              <button type="submit" class="rd-btn sm primary">
                Search
              </button>
              {searchQuery && (
                <button
                  type="button"
                  class="rd-btn sm"
                  onClick={() => {
                    setSearchDraft('');
                    onSearchSubmit('');
                    setShowSearchBar(false);
                  }}
                >
                  Clear
                </button>
              )}
            </form>
          )}

          {!isSavedFeed && !isOfflineLibrary && !searchQuery && (
            <div class="rd-sort-bar" role="tablist" aria-label="Sort posts">
              {sortOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  class={`rd-pill${sort === opt.value ? ' active' : ''}`}
                  onClick={() => onChangeSort(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {(offlineMode || isBrowserOffline) && (
          <div class="rd-offline-banner" role="status">
            <span>
              ✈ {isBrowserOffline ? 'Device Offline — reading from cache' : 'Offline Mode — reading cached feeds & threads'}
            </span>
            {offlineMode && !isBrowserOffline && (
              <button type="button" class="rd-btn sm" onClick={onDisableOfflineMode}>
                Go Online
              </button>
            )}
          </div>
        )}

        {downloadProgress?.active && (
          <div class="rd-download-banner" role="status">
            <div class="rd-row">
              <span>{downloadProgress.status}</span>
              <button type="button" class="rd-btn sm" onClick={onCancelDownload}>
                Stop
              </button>
            </div>
            <div class="rd-progress-track">
              <div
                class="rd-progress-fill"
                style={`width: ${Math.min(
                  100,
                  Math.round(
                    (downloadProgress.bytesUsed / Math.max(1, downloadProgress.maxBytes)) * 100
                  )
                )}%;`}
              />
            </div>
          </div>
        )}

        <div class="rd-feed-inner">
          {loading && visiblePosts.length === 0 && (
            <div class="rd-state">
              <div>Loading posts…</div>
            </div>
          )}

          {error && (
            <div class="rd-state">
              <div style="color: var(--nsfw);">{error}</div>
              <button type="button" class="rd-btn primary sm" onClick={onRefresh}>
                Retry
              </button>
            </div>
          )}

          {!loading && !error && visiblePosts.length === 0 && (
            <div class="rd-state">
              <div>
                {isSavedFeed
                  ? 'No saved posts yet. Tap ☆ on any post to bookmark it locally.'
                  : isOfflineLibrary
                  ? 'No downloaded posts yet. Open the sidebar (☰) and tap "⬇ Download Feed" to save posts, comments, and photos for offline viewing.'
                  : hideRead && posts.length > 0
                  ? 'All loaded posts have been read.'
                  : 'No posts found for this feed.'}
              </div>
              {diagnostic && (
                <div style="font-size: 12px; color: var(--text-dim); font-family: ui-monospace, Menlo, monospace;">
                  {diagnostic}
                </div>
              )}
              {!isSavedFeed && !isOfflineLibrary && (
                <button type="button" class="rd-btn sm" onClick={hideRead && posts.length > 0 ? onToggleHideRead : onRefresh}>
                  {hideRead && posts.length > 0 ? 'Show Read Posts' : 'Refresh'}
                </button>
              )}
            </div>
          )}

          {visiblePosts.map((post) => {
            const isRead = readPostIds.has(post.id);
            const isSaved = savedPostIds.has(post.id);
            const isCachedOffline = cachedThreadIds.has(post.id);
            const isSelected = selectedPostId === post.id;
            const hasPlayableVideo = Boolean(post.videoHlsUrl || post.videoUrl);
            const externalEmbed = !hasPlayableVideo ? parseExternalVideoEmbed(post.contentHref) : null;
            const isExtLink = !hasPlayableVideo && !externalEmbed && isExternalLinkPost(post);
            // Only use verified high-res mediaUrls[0] for full-width cards (never blow up low-res thumbnails)
            const heroUrl = post.mediaUrls[0] || undefined;
            const compactThumb = post.mediaUrls[0] || post.videoPosterUrl || externalEmbed?.thumbnailUrl || post.thumbnailUrl;
            const isCompact = density === 'compact';

            return (
              <article
                key={post.id}
                data-post-id={post.id}
                class={`rd-post-card${isRead ? ' read' : ''}${isSelected ? ' selected' : ''}${
                  isCompact ? ' compact' : ''
                }`}
                onPointerDown={() => {
                  if (!offlineMode && !isBrowserOffline) {
                    prefetchThreadNow(post, 'best');
                  }
                }}
                onClick={(e) => {
                  const cardEl = e.currentTarget as HTMLElement;
                  const top = cardEl.getBoundingClientRect().top;
                  clickAnchorRef.current = { postId: post.id, viewportTop: top };
                  if (isSplitPaneScroll) {
                    liveSplitAnchorRef.current = { postId: post.id, viewportTop: top };
                  }
                  onSelectPost(post);
                }}
              >
                <div class="rd-post-main">
                  <div class="rd-post-meta">
                    <button
                      type="button"
                      class="rd-sub-pill"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (post.subreddit) onNavigateSubreddit(post.subreddit);
                      }}
                      title={`Jump to r/${post.subreddit}`}
                    >
                      {post.subredditIconUrl ? (
                        <img
                          class="rd-sub-icon"
                          src={post.subredditIconUrl}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <span class="rd-sub-icon-fallback">{post.subreddit.slice(0, 1) || 'r'}</span>
                      )}
                      <span>r/{post.subreddit}</span>
                    </button>
                    <span>u/{post.author}</span>
                    {post.createdTimestamp && <span>· {formatRelativeTime(post.createdTimestamp)}</span>}
                    {post.isStickied && <span class="rd-badge sticky">Pinned</span>}
                    {post.isNsfw && <span class="rd-badge nsfw">NSFW</span>}
                    {post.flair && <span class="rd-badge">{post.flair}</span>}
                  </div>
                  <h3 class="rd-post-title">{post.title}</h3>

                  {!isCompact && hasPlayableVideo && (
                    <MediaPlayer
                      post={post}
                      muteAll={muteAll}
                      onToggleMuteAll={onToggleMuteAll}
                      onToggleAutoPlay={onToggleAutoPlay}
                      autoPlayOnScroll={autoPlayVideos}
                      showTimeline={showVideoTimeline}
                    />
                  )}

                  {!isCompact && externalEmbed && (
                    <ExternalEmbed
                      embed={externalEmbed}
                      post={post}
                      offlineMode={offlineMode || isBrowserOffline}
                      autoPlayOnScroll={autoPlayVideos}
                      muteAll={muteAll}
                      onToggleMuteAll={onToggleMuteAll}
                      onToggleAutoPlay={onToggleAutoPlay}
                    />
                  )}

                  {!isCompact && isExtLink && (
                    <ExternalLinkCard
                      post={post}
                      offlineMode={offlineMode || isBrowserOffline}
                    />
                  )}

                  {!isCompact && !hasPlayableVideo && !externalEmbed && !isExtLink && post.mediaUrls.length > 1 && (
                    <GalleryCarousel
                      images={post.mediaUrls}
                      title={post.title}
                      offlineMode={offlineMode || isBrowserOffline}
                      onOpenLightbox={onOpenLightbox}
                    />
                  )}

                  {!isCompact && !hasPlayableVideo && !externalEmbed && !isExtLink && post.mediaUrls.length === 1 && heroUrl && (
                    <div class="rd-card-media">
                      <OfflineImg
                        class="rd-card-img"
                        src={heroUrl}
                        preferOffline={offlineMode || isBrowserOffline}
                        alt=""
                        loading="lazy"
                        onLoad={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          if (img.naturalWidth > 0 && img.naturalWidth < 260) {
                            const wrap = img.closest('.rd-card-media') as HTMLElement | null;
                            if (wrap) wrap.style.display = 'none';
                          }
                        }}
                      />
                      <button
                        type="button"
                        class="rd-media-expand-btn"
                        aria-label="View photo fullscreen"
                        title="View photo fullscreen"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenLightbox(post.mediaUrls, 0, post.title);
                        }}
                      >
                        ⤢
                      </button>
                      {post.isGif && <span class="rd-media-pill">GIF</span>}
                    </div>
                  )}

                  {!isCompact && !hasPlayableVideo && !externalEmbed && !isExtLink && !heroUrl && post.bodyPreviewText && (
                    <p class="rd-post-excerpt">{post.bodyPreviewText}</p>
                  )}

                  <div class="rd-post-stats">
                    <span>▲ {formatScore(post.score)}</span>
                    <span>💬 {post.commentCount ?? '•'}</span>
                    {isCachedOffline && (
                      <span class="rd-cached-dot" title="Available offline">
                        ⬇ Offline
                      </span>
                    )}
                    <button
                      type="button"
                      class="rd-btn sm ghost"
                      style={`min-height: 24px; padding: 0 6px; font-size: 13px; color: ${
                        isSaved ? 'var(--accent)' : 'var(--text-muted)'
                      };`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSavePost(post);
                      }}
                      title={isSaved ? 'Remove bookmark' : 'Save post locally'}
                      aria-label={isSaved ? 'Remove bookmark' : 'Save post locally'}
                    >
                      {isSaved ? '★ Saved' : '☆ Save'}
                    </button>
                    <button
                      type="button"
                      class="rd-btn sm ghost"
                      style={`min-height: 24px; padding: 0 6px; font-size: 13px; color: ${
                        copiedPostId === post.id ? 'var(--sticky)' : 'var(--text-muted)'
                      };`}
                      onClick={(e) => void handleSharePost(e, post)}
                      title="Share link"
                      aria-label="Share link"
                    >
                      {copiedPostId === post.id ? '✓ Copied' : '↗ Share'}
                    </button>
                    {isCompact && post.domain && !post.domain.includes('reddit.com') && post.contentHref && (
                      <a
                        href={post.contentHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style="color: var(--op-text); text-decoration: none; margin-left: auto;"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {post.domain} ↗
                      </a>
                    )}
                  </div>
                </div>

                {isCompact && compactThumb && (
                  <OfflineImg
                    class="rd-thumb"
                    src={compactThumb}
                    preferOffline={offlineMode || isBrowserOffline}
                    alt=""
                    loading="lazy"
                  />
                )}
              </article>
            );
          })}

          {!isSavedFeed && !isOfflineLibrary && posts.length > 0 && hasMore && (
            <div class="rd-load-more" ref={sentinelRef}>
              <button type="button" class="rd-btn" onClick={onLoadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading more posts…' : 'Load more posts'}
              </button>
            </div>
          )}
        </div>
      </div>

      {showQuickPill && !isSplitPaneScroll && (
        <div class="rd-quick-pill" role="toolbar" aria-label="Quick navigation">
          <button
            type="button"
            class="rd-btn sm ghost"
            onClick={onOpenSidebar}
            aria-label="Open Subreddits"
            title="Open Subreddits"
          >
            ☰
          </button>
        </div>
      )}
    </section>
  );
}
