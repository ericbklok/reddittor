import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFeedPage, type FeedTarget } from '../fetcher';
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
  diagnostic?: string;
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

  // Default to the user's account Home feed unless they opened a specific /r/<subname> URL
  const [selectedFeed, setSelectedFeed] = useState<string>(() => {
    const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_]+)/i);
    if (match && match[1] && match[1].toLowerCase() !== 'popular' && match[1].toLowerCase() !== 'all') {
      return match[1];
    }
    return '__HOME__';
  });

  const [sort, setSort] = useState<FeedSort>('hot');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);

  const [feedCache, setFeedCache] = useState<Record<string, CachedFeed>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const feedKey = `${selectedFeed}:${sort}`;
  const currentFeed = feedCache[feedKey] ?? { posts: [], nextPageUrl: null };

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
      const page = await fetchFeedPage(feedTarget, sort, null, controller.signal);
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
  }, [feedKey, targetSignature]);

  const handleLoadMore = async () => {
    if (!currentFeed.nextPageUrl || loadingMore || loading) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await fetchFeedPage(feedTarget, sort, currentFeed.nextPageUrl);
      setFeedCache((prev) => {
        const existing = prev[feedKey] ?? { posts: [], nextPageUrl: null };
        const seen = new Set(existing.posts.map((p) => p.id));
        const newPosts = page.posts.filter((p) => !seen.has(p.id));
        return {
          ...prev,
          [feedKey]: {
            posts: [...existing.posts, ...newPosts],
            // Stop infinite scroll if the next page yielded zero new posts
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
      setSelectedFeed('__HOME__');
    }
  };

  const handleSelectFeed = (feed: string) => {
    setSelectedFeed(feed);
    if (feed !== '__HOME__' && sort === 'best') {
      setSort('hot');
    }
  };

  const handleSelectPost = (post: Post) => {
    setSelectedPost(post);
    setReadPostIds((prev) => markPostRead(post.id, prev));
  };

  const resolvedTheme = resolveTheme(prefs.theme);
  const feedTitle =
    selectedFeed === '__HOME__'
      ? 'My Home'
      : selectedFeed === '__ALL__'
      ? 'All Followed'
      : `r/${selectedFeed}`;

  const handleToggleMuteAll = () => {
    const nextMuted = !prefs.muteAll;
    handleUpdatePrefs({ ...prefs, muteAll: nextMuted });
  };

  return (
    <div
      class="rd-app"
      data-theme={resolvedTheme}
      style={`--card-img-max-h: ${prefs.imageMaxHeight}px;`}
    >
      <SubredditSidebar
        isOpen={sidebarOpen}
        selectedFeed={selectedFeed}
        prefs={prefs}
        onSelectFeed={handleSelectFeed}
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
          posts={currentFeed.posts}
          sort={sort}
          density={prefs.density}
          muteAll={prefs.muteAll}
          selectedPostId={selectedPost?.id ?? null}
          readPostIds={readPostIds}
          loading={loading}
          loadingMore={loadingMore}
          error={error}
          diagnostic={currentFeed.diagnostic}
          hasMore={Boolean(currentFeed.nextPageUrl)}
          onOpenSidebar={() => setSidebarOpen(true)}
          onToggleMuteAll={handleToggleMuteAll}
          onChangeSort={(s) => setSort(s)}
          onSelectPost={handleSelectPost}
          onRefresh={() => void loadFeed(true)}
          onLoadMore={() => void handleLoadMore()}
        />

        <ThreadView
          post={selectedPost}
          hideAutoMod={prefs.hideAutoMod}
          muteAll={prefs.muteAll}
          onToggleMuteAll={handleToggleMuteAll}
          onClose={() => setSelectedPost(null)}
        />
      </main>
    </div>
  );
}
