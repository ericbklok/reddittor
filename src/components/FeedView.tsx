import { useEffect, useRef } from 'preact/hooks';
import { loadScrollBookmarks, saveScrollBookmark } from '../storage';
import type { DensityMode, FeedSort, Post } from '../types';
import { formatRelativeTime, formatScore } from '../utils/format';
import { MediaPlayer } from './MediaPlayer';

export interface FeedViewProps {
  feedKey: string;
  title: string;
  isHomeFeed: boolean;
  posts: Post[];
  sort: FeedSort;
  density: DensityMode;
  muteAll: boolean;
  selectedPostId: string | null;
  readPostIds: Set<string>;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  diagnostic?: string;
  hasMore: boolean;
  onOpenSidebar: () => void;
  onToggleMuteAll: () => void;
  onChangeSort: (sort: FeedSort) => void;
  onSelectPost: (post: Post) => void;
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
  posts,
  sort,
  density,
  muteAll,
  selectedPostId,
  readPostIds,
  loading,
  loadingMore,
  error,
  diagnostic,
  hasMore,
  onOpenSidebar,
  onToggleMuteAll,
  onChangeSort,
  onSelectPost,
  onRefresh,
  onLoadMore,
}: FeedViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const restoredForKey = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;

  // Restore saved scroll position once posts for this feedKey are loaded
  useEffect(() => {
    if (loading || posts.length === 0) return;
    if (restoredForKey.current === feedKey) return;
    restoredForKey.current = feedKey;

    const bookmarks = loadScrollBookmarks();
    const saved = bookmarks[feedKey];
    const el = scrollRef.current;
    if (!el || !saved) return;

    requestAnimationFrame(() => {
      if (saved.topPostId) {
        const targetCard = el.querySelector(`[data-post-id="${CSS.escape(saved.topPostId)}"]`) as HTMLElement | null;
        if (targetCard) {
          el.scrollTop = targetCard.offsetTop;
          return;
        }
      }
      el.scrollTop = saved.scrollTop;
    });
  }, [feedKey, loading, posts.length]);

  // Infinite scroll: trigger onLoadMore smoothly 400px before bottom
  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !hasMore || loading || loadingMore || error) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreRef.current();
        }
      },
      { root, rootMargin: '400px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, error, posts.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const cards = el.querySelectorAll<HTMLElement>('[data-post-id]');
      let topPostId: string | undefined;
      for (const card of Array.from(cards)) {
        if (card.offsetTop + card.offsetHeight >= el.scrollTop + 8) {
          topPostId = card.dataset.postId;
          break;
        }
      }
      saveScrollBookmark(feedKey, {
        scrollTop: el.scrollTop,
        topPostId,
        savedAt: Date.now(),
      });
    }, 200);
  };

  const sortOptions = isHomeFeed ? HOME_SORT_OPTIONS : SUB_SORT_OPTIONS;

  return (
    <section class="rd-feed-pane" aria-label="Post Feed">
      <header class="rd-header">
        <button type="button" class="rd-btn ghost" onClick={onOpenSidebar} aria-label="Open Subreddits">
          ☰
        </button>
        <div class="rd-header-title">{title}</div>
        <button
          type="button"
          class={`rd-btn sm${muteAll ? ' active' : ''}`}
          onClick={onToggleMuteAll}
          title={muteAll ? 'All videos muted (tap to unmute)' : 'Tap to mute all videos'}
          aria-label={muteAll ? 'Unmute all videos' : 'Mute all videos'}
        >
          {muteAll ? '🔇 Muted' : '🔊 Sound'}
        </button>
        <button type="button" class="rd-btn sm" onClick={onRefresh} disabled={loading} title="Refresh feed">
          ↻
        </button>
      </header>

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

      <div class="rd-scroll" ref={scrollRef} onScroll={handleScroll}>
        <div class="rd-feed-inner">
          {loading && posts.length === 0 && (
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

          {!loading && !error && posts.length === 0 && (
            <div class="rd-state">
              <div>No posts found for this feed.</div>
              {diagnostic && (
                <div style="font-size: 12px; color: var(--text-dim); font-family: ui-monospace, Menlo, monospace;">
                  {diagnostic}
                </div>
              )}
              <button type="button" class="rd-btn sm" onClick={onRefresh}>
                Refresh
              </button>
            </div>
          )}

          {posts.map((post) => {
            const isRead = readPostIds.has(post.id);
            const isSelected = selectedPostId === post.id;
            const hasPlayableVideo = Boolean(post.videoHlsUrl || post.videoUrl);
            // Only use verified high-res mediaUrls[0] for full-width cards (never blow up low-res thumbnails)
            const heroUrl = post.mediaUrls[0] || undefined;
            const compactThumb = post.mediaUrls[0] || post.videoPosterUrl || post.thumbnailUrl;
            const isCompact = density === 'compact';

            return (
              <article
                key={post.id}
                data-post-id={post.id}
                class={`rd-post-card${isRead ? ' read' : ''}${isSelected ? ' selected' : ''}${
                  isCompact ? ' compact' : ''
                }`}
                onClick={() => onSelectPost(post)}
              >
                <div class="rd-post-main">
                  <div class="rd-post-meta">
                    <span class="rd-sub-pill">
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
                    </span>
                    <span>u/{post.author}</span>
                    {post.createdTimestamp && <span>· {formatRelativeTime(post.createdTimestamp)}</span>}
                    {post.isStickied && <span class="rd-badge sticky">Pinned</span>}
                    {post.isNsfw && <span class="rd-badge nsfw">NSFW</span>}
                    {post.flair && <span class="rd-badge">{post.flair}</span>}
                  </div>
                  <h3 class="rd-post-title">{post.title}</h3>

                  {!isCompact && hasPlayableVideo && (
                    <MediaPlayer post={post} muteAll={muteAll} />
                  )}

                  {!isCompact && !hasPlayableVideo && heroUrl && (
                    <div class="rd-card-media">
                      <img
                        class="rd-card-img"
                        src={heroUrl}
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
                      {post.mediaUrls.length > 1 && (
                        <span class="rd-media-pill">🖼 {post.mediaUrls.length} photos</span>
                      )}
                      {post.isGif && <span class="rd-media-pill">GIF</span>}
                    </div>
                  )}

                  {!isCompact && !hasPlayableVideo && !heroUrl && post.bodyPreviewText && (
                    <p class="rd-post-excerpt">{post.bodyPreviewText}</p>
                  )}

                  <div class="rd-post-stats">
                    <span>▲ {formatScore(post.score)}</span>
                    <span>💬 {post.commentCount ?? '•'}</span>
                    {post.domain && !post.domain.includes('reddit.com') && <span>{post.domain}</span>}
                  </div>
                </div>

                {isCompact && compactThumb && (
                  <img class="rd-thumb" src={compactThumb} alt="" loading="lazy" />
                )}
              </article>
            );
          })}

          {posts.length > 0 && hasMore && (
            <div class="rd-load-more" ref={sentinelRef}>
              <button type="button" class="rd-btn" onClick={onLoadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading more posts…' : 'Load more posts'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
