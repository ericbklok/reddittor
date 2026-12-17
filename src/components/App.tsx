import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFeedPage } from '../fetcher';
import {
  loadPreferences,
  loadReadPostIds,
  markPostRead,
  savePreferences,
} from '../storage';
import type { FeedSort, Post, UserPreferences } from '../types';
import { FeedView } from './FeedView';
import { SubredditSidebar } from './SubredditSidebar';
import { ThreadView } from './ThreadView';

interface CachedFeed {
  posts: Post[];
  nextPageUrl: string | null;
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

  // Initialize selected feed from current URL if visiting /r/<subname>
  const [selectedFeed, setSelectedFeed] = useState<string>(() => {
    const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_]+)/i);
    if (match && match[1] && match[1].toLowerCase() !== 'popular' && match[1].toLowerCase() !== 'all') {
      return match[1];
    }
    return '__ALL__';
  });

  const [sort, setSort] = useState<FeedSort>('hot');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);

  // In-memory feed cache keyed by `${selectedFeed}:${sort}` so switching feeds
  // or opening/closing threads never wipes loaded posts or scroll position.
  const [feedCache, setFeedCache] = useState<Record<string, CachedFeed>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const feedKey = `${selectedFeed}:${sort}`;
  const currentFeed = feedCache[feedKey] ?? { posts: [], nextPageUrl: null };

  const targetSubreddits = useMemo(
    () => (selectedFeed === '__ALL__' ? prefs.followedSubreddits : [selectedFeed]),
    [selectedFeed, prefs.followedSubreddits]
  );

  const loadFeed = async (forceRefresh = false) => {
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
      const page = await fetchFeedPage(targetSubreddits, sort, null, controller.signal);
      if (controller.signal.aborted) return;
      setFeedCache((prev) => ({
        ...prev,
        [feedKey]: { posts: page.posts, nextPageUrl: page.nextPageUrl },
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
  }, [feedKey, targetSubreddits.join('+')]);

  const handleLoadMore = async () => {
    if (!currentFeed.nextPageUrl || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await fetchFeedPage(targetSubreddits, sort, currentFeed.nextPageUrl);
      setFeedCache((prev) => {
        const existing = prev[feedKey] ?? { posts: [], nextPageUrl: null };
        const seen = new Set(existing.posts.map((p) => p.id));
        const merged = [...existing.posts, ...page.posts.filter((p) => !seen.has(p.id))];
        return {
          ...prev,
          [feedKey]: { posts: merged, nextPageUrl: page.nextPageUrl },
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

  const handleAddSubreddit = (sub: string) => {
    if (prefs.followedSubreddits.some((s) => s.toLowerCase() === sub.toLowerCase())) {
      setSelectedFeed(sub);
      return;
    }
    const next: UserPreferences = {
      ...prefs,
      followedSubreddits: [...prefs.followedSubreddits, sub],
    };
    handleUpdatePrefs(next);
    setSelectedFeed(sub);
  };

  const handleRemoveSubreddit = (sub: string) => {
    const next: UserPreferences = {
      ...prefs,
      followedSubreddits: prefs.followedSubreddits.filter((s) => s.toLowerCase() !== sub.toLowerCase()),
    };
    handleUpdatePrefs(next);
    if (selectedFeed.toLowerCase() === sub.toLowerCase()) {
      setSelectedFeed('__ALL__');
    }
  };

  const handleSelectPost = (post: Post) => {
    setSelectedPost(post);
    setReadPostIds((prev) => markPostRead(post.id, prev));
  };

  const resolvedTheme = resolveTheme(prefs.theme);
  const feedTitle = selectedFeed === '__ALL__' ? 'All Followed' : `r/${selectedFeed}`;

  return (
    <div class="rd-app" data-theme={resolvedTheme}>
      <SubredditSidebar
        isOpen={sidebarOpen}
        selectedFeed={selectedFeed}
        prefs={prefs}
        onSelectFeed={(f) => setSelectedFeed(f)}
        onAddSubreddit={handleAddSubreddit}
        onRemoveSubreddit={handleRemoveSubreddit}
        onUpdatePrefs={handleUpdatePrefs}
        onCloseMobile={() => setSidebarOpen(false)}
        onViewOriginalReddit={onViewOriginalReddit}
      />

      <main class="rd-main">
        <FeedView
          feedKey={feedKey}
          title={feedTitle}
          posts={currentFeed.posts}
          sort={sort}
          density={prefs.density}
          selectedPostId={selectedPost?.id ?? null}
          readPostIds={readPostIds}
          loading={loading}
          loadingMore={loadingMore}
          error={error}
          hasMore={Boolean(currentFeed.nextPageUrl)}
          onOpenSidebar={() => setSidebarOpen(true)}
          onChangeSort={(s) => setSort(s)}
          onSelectPost={handleSelectPost}
          onRefresh={() => void loadFeed(true)}
          onLoadMore={() => void handleLoadMore()}
        />

        <ThreadView
          post={selectedPost}
          hideAutoMod={prefs.hideAutoMod}
          onClose={() => setSelectedPost(null)}
        />
      </main>
    </div>
  );
}
