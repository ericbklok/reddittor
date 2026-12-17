import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFeedPage, searchPosts, type FeedTarget } from '../fetcher';
import {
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

function resolveTheme(mode: UserPreferences['theme']): 'dark' | 'light' | 'amoled' {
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
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const [feedCache, setFeedCache] = useState<Record<string, CachedFeed>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isSavedFeed = selectedFeed === '__SAVED__';
  const currentSubreddit =
    selectedFeed !== '__HOME__' && selectedFeed !== '__ALL__' && selectedFeed !== '__SAVED__'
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

  const loadFeed = async (forceRefresh = false) => {
    if (isSavedFeed) {
      setLoading(false);
      setError(null);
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
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Failed to load posts.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeed(false);
    return () => abortRef.current?.abort();
  }, [feedKey, targetSignature, isSavedFeed]);

  const handleLoadMore = async () => {
    if (isSavedFeed || !currentFeed.nextPageUrl || loadingMore || loading) return;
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
        return {
          ...prev,
          [feedKey]: {
            posts: [...existing.posts, ...newPosts],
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
    setPrefs(next);
    savePreferences(next);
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
    if (nextFeed !== '__HOME__' && nextFeed !== '__ALL__' && nextFeed !== '__SAVED__') {
      setRecentSubreddits((prev) => recordRecentSubreddit(nextFeed, prev));
    }
    // Dismiss mobile thread overlay so user immediately sees the subreddit they jumped to
    setSelectedPost(null);
  };

  const handleGoBack = () => {
    if (feedHistory.length === 0) return;
    const prevEntry = feedHistory[feedHistory.length - 1];
    setFeedHistory((prev) => prev.slice(0, -1));
    setSelectedFeed(prevEntry.feed);
    setSort(prevEntry.sort);
    setSearchQuery(prevEntry.searchQuery);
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

  const handleSelectPost = (post: Post) => {
    setSelectedPost(post);
    setReadPostIds((prev) => markPostRead(post.id, prev));
  };

  const handleToggleSavePost = (post: Post) => {
    setSavedPosts((prev) => toggleSavedPost(post, prev));
  };

  const handleToggleMuteAll = () => {
    handleUpdatePrefs({ ...prefs, muteAll: !prefs.muteAll });
  };

  // On narrow screens (< 840px), lock background window scroll while the slide-over thread is open
  useEffect(() => {
    const isNarrow = window.innerWidth < 840;
    if (selectedPost && isNarrow) {
      document.documentElement.style.overflow = 'hidden';
      return () => {
        document.documentElement.style.overflow = '';
      };
    }
    document.documentElement.style.overflow = '';
    return undefined;
  }, [Boolean(selectedPost)]);

  const resolvedTheme = resolveTheme(prefs.theme);
  const feedTitle = searchQuery
    ? `Search: "${searchQuery}"`
    : selectedFeed === '__HOME__'
    ? 'My Home'
    : selectedFeed === '__ALL__'
    ? 'All Followed'
    : selectedFeed === '__SAVED__'
    ? 'Saved Posts'
    : `r/${selectedFeed}`;

  return (
    <div
      class={`rd-app${selectedPost ? ' has-thread' : ''}`}
      data-theme={resolvedTheme}
      style={`--card-img-max-h: ${prefs.imageMaxHeight}px;`}
    >
      <SubredditSidebar
        isOpen={sidebarOpen}
        selectedFeed={selectedFeed}
        savedCount={savedPosts.length}
        prefs={prefs}
        onSelectFeed={(f) => navigateToFeed(f)}
        onAddSubreddit={handleAddSubreddit}
        onRemoveSubreddit={handleRemoveSubreddit}
        onUpdatePrefs={handleUpdatePrefs}
        onCloseMobile={() => setSidebarOpen(false)}
        onViewOriginalReddit={onViewOriginalReddit}
      />

      <main class={`rd-main${selectedPost ? ' has-thread' : ''}`}>
        <FeedView
          feedKey={feedKey}
          title={feedTitle}
          isHomeFeed={selectedFeed === '__HOME__'}
          isSavedFeed={isSavedFeed}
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
          onSearchSubmit={(q) => setSearchQuery(q)}
          onChangeSort={(s) => setSort(s)}
          onSelectPost={handleSelectPost}
          onToggleSavePost={handleToggleSavePost}
          onNavigateSubreddit={(sub) => navigateToFeed(sub)}
          onOpenLightbox={(images, index, title) => setLightbox({ images, index, title })}
          onRefresh={() => void loadFeed(true)}
          onLoadMore={() => void handleLoadMore()}
        />

        <ThreadView
          post={selectedPost}
          hideAutoMod={prefs.hideAutoMod}
          muteAll={prefs.muteAll}
          showVideoTimeline={prefs.showVideoTimeline}
          isSaved={Boolean(selectedPost && savedPostIds.has(selectedPost.id))}
          onToggleMuteAll={handleToggleMuteAll}
          onToggleSavePost={handleToggleSavePost}
          onNavigateSubreddit={(sub) => navigateToFeed(sub)}
          onOpenLightbox={(images, index, title) => setLightbox({ images, index, title })}
          onClose={() => setSelectedPost(null)}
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
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
