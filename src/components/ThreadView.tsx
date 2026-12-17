import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  countOPComments,
  filterAutoMod,
  filterTreeBySearch,
  filterTreeForOP,
  spliceMoreComments,
} from '../commentTree';
import { fetchMoreComments, fetchThread } from '../fetcher';
import type { CommentNode, CommentSort, MoreCommentsStub, Post } from '../types';
import { formatRelativeTime, formatScore } from '../utils/format';
import { CommentItem } from './CommentItem';
import { MediaPlayer } from './MediaPlayer';

export interface ThreadViewProps {
  post: Post | null;
  hideAutoMod: boolean;
  muteAll: boolean;
  onToggleMuteAll: () => void;
  onClose: () => void;
}

const COMMENT_SORTS: Array<{ value: CommentSort; label: string }> = [
  { value: 'best', label: 'Best' },
  { value: 'top', label: 'Top' },
  { value: 'new', label: 'New' },
  { value: 'qa', label: 'Q&A' },
  { value: 'controversial', label: 'Controversial' },
];

export function ThreadView({ post, hideAutoMod, muteAll, onToggleMuteAll, onClose }: ThreadViewProps) {
  const [fullPost, setFullPost] = useState<Post | null>(post);
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [topLevelMoreStubs, setTopLevelMoreStubs] = useState<MoreCommentsStub[]>([]);
  const [sort, setSort] = useState<CommentSort>('best');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Comment navigation state
  const [opOnly, setOpOnly] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [loadingStubIds, setLoadingStubIds] = useState<Set<string>>(new Set());

  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; locked?: 'h' | 'v' } | null>(null);
  const [dragX, setDragX] = useState(0);

  useEffect(() => {
    setFullPost(post);
    setOpOnly(false);
    setShowSearch(false);
    setSearchQuery('');
    setCollapsedIds(new Set());
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    if (!post) {
      setComments([]);
      setTopLevelMoreStubs([]);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchThread(post, sort, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setFullPost(data.post ?? post);
        setComments(data.comments);
        setTopLevelMoreStubs(data.topLevelMoreStubs);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load comments.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [post?.id, sort]);

  const opAuthor = fullPost?.author ?? post?.author;

  const opCount = useMemo(() => countOPComments(comments, opAuthor), [comments, opAuthor]);

  const visibleComments = useMemo(() => {
    let list = filterAutoMod(comments, hideAutoMod);
    if (opOnly) {
      list = filterTreeForOP(list, opAuthor);
    }
    if (searchQuery.trim()) {
      list = filterTreeBySearch(list, searchQuery);
    }
    return list;
  }, [comments, hideAutoMod, opOnly, opAuthor, searchQuery]);

  const allTopLevelCollapsed =
    visibleComments.length > 0 && visibleComments.every((c) => collapsedIds.has(c.id));

  const toggleCollapse = (commentId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  };

  const toggleCollapseAllTopLevel = () => {
    if (allTopLevelCollapsed) {
      setCollapsedIds(new Set());
    } else {
      setCollapsedIds(new Set(visibleComments.map((c) => c.id)));
    }
  };

  const handleLoadMoreStub = async (stub: MoreCommentsStub) => {
    setLoadingStubIds((prev) => new Set(prev).add(stub.id));
    try {
      const { comments: fetched, moreStubs } = await fetchMoreComments(stub, opAuthor);
      setComments((prev) => spliceMoreComments(prev, stub.id, fetched, stub.parentId));
      if (!stub.parentId) {
        setTopLevelMoreStubs((prev) => [
          ...prev.filter((s) => s.id !== stub.id),
          ...moreStubs,
        ]);
      }
    } catch {
      // Silently keep stub so user can retry
    } finally {
      setLoadingStubIds((prev) => {
        const next = new Set(prev);
        next.delete(stub.id);
        return next;
      });
    }
  };

  const jumpTopLevel = (direction: 'next' | 'prev') => {
    const container = scrollRef.current;
    if (!container) return;
    const topNodes = Array.from(container.querySelectorAll<HTMLElement>('.rd-comment[data-depth="0"]'));
    if (topNodes.length === 0) return;

    const currentScroll = container.scrollTop;
    const stickyOffset = 58; // sticky toolbar height

    if (direction === 'next') {
      const target = topNodes.find((el) => el.offsetTop - stickyOffset > currentScroll + 8);
      if (target) {
        container.scrollTo({ top: Math.max(0, target.offsetTop - stickyOffset), behavior: 'smooth' });
      }
    } else {
      const reversed = [...topNodes].reverse();
      const target = reversed.find((el) => el.offsetTop - stickyOffset < currentScroll - 8);
      if (target) {
        container.scrollTo({ top: Math.max(0, target.offsetTop - stickyOffset), behavior: 'smooth' });
      } else {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // Swipe right from anywhere on the thread pane (iPad or iPhone) to close it
  const handleTouchStart = (e: TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('pre, table, input, select, textarea')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);

    if (!start.locked) {
      if (dx > 14 && dx > dy * 1.4) {
        start.locked = 'h';
      } else if (dy > 14) {
        start.locked = 'v';
      }
    }

    if (start.locked === 'h' && dx > 0) {
      setDragX(dx);
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) {
      setDragX(0);
      return;
    }
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    setDragX(0);
    if (start.locked === 'h' && dx > 75 && dx > dy * 1.3) {
      onClose();
    }
  };

  const activePost = fullPost ?? post;

  return (
    <section
      class={`rd-thread-pane${activePost ? ' open' : ''}`}
      aria-label="Post and Comments"
      style={dragX > 0 ? `transform: translateX(${dragX}px); transition: none;` : undefined}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchStartRef.current = null;
        setDragX(0);
      }}
    >
      {!activePost ? (
        <div class="rd-state" style="margin: auto;">
          <div style="font-size: 16px; font-weight: 600;">Select a post to read</div>
          <div>Your feed position stays locked on the left.</div>
        </div>
      ) : (
        <>
          <header class="rd-header">
            <button type="button" class="rd-btn sm" onClick={onClose} aria-label="Back to feed">
              ← Back
            </button>
            <div class="rd-header-title">r/{activePost.subreddit}</div>
            <button
              type="button"
              class={`rd-btn sm${muteAll ? ' active' : ''}`}
              onClick={onToggleMuteAll}
              title={muteAll ? 'All videos muted (tap to unmute)' : 'Tap to mute all videos'}
              aria-label={muteAll ? 'Unmute all videos' : 'Mute all videos'}
            >
              {muteAll ? '🔇' : '🔊'}
            </button>
            <a
              class="rd-btn sm ghost"
              href={`https://www.reddit.com${activePost.permalink}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on Reddit"
            >
              ↗
            </a>
          </header>

          <div class="rd-scroll" ref={scrollRef}>
            <article class="rd-thread-post">
              <div class="rd-post-meta">
                <span class="rd-sub-tag">r/{activePost.subreddit}</span>
                <span>· u/{activePost.author}</span>
                {activePost.createdTimestamp && (
                  <span>· {formatRelativeTime(activePost.createdTimestamp)}</span>
                )}
                <span>· ▲ {formatScore(activePost.score)}</span>
                {activePost.flair && <span class="rd-badge">{activePost.flair}</span>}
              </div>

              <h1 class="rd-thread-title">{activePost.title}</h1>

              {(activePost.videoHlsUrl || activePost.videoUrl) ? (
                <MediaPlayer post={activePost} muteAll={muteAll} inThread />
              ) : (
                <>
                  {activePost.mediaUrls.length > 0 && (
                    <div class="rd-media-grid">
                      {activePost.mediaUrls.map((url) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                          <img class="rd-media-img" src={url} alt="" loading="lazy" />
                        </a>
                      ))}
                    </div>
                  )}

                  {activePost.postType === 'video' && (
                    <a
                      class="rd-link-card"
                      href={`https://www.reddit.com${activePost.permalink}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>▶ External video — open on Reddit to play</span>
                      <span>↗</span>
                    </a>
                  )}
                </>
              )}

              {activePost.contentHref &&
                activePost.postType === 'link' &&
                !activePost.contentHref.includes('reddit.com') && (
                  <a
                    class="rd-link-card"
                    href={activePost.contentHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      🔗 {activePost.domain || activePost.contentHref}
                    </span>
                    <span>↗</span>
                  </a>
                )}

              {activePost.bodyHtml && (
                <div
                  class="rd-thread-body"
                  dangerouslySetInnerHTML={{ __html: activePost.bodyHtml }}
                />
              )}
            </article>

            {/* Sticky Comment Navigation Toolbar */}
            <div class="rd-comment-toolbar">
              <select
                class="rd-select"
                aria-label="Comment sort"
                value={sort}
                onChange={(e) => setSort((e.target as HTMLSelectElement).value as CommentSort)}
              >
                {COMMENT_SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                class={`rd-btn sm${opOnly ? ' active' : ''}`}
                onClick={() => setOpOnly((v) => !v)}
                title="Show only OP comments with their parent context"
              >
                OP{opCount > 0 ? ` · ${opCount}` : ''}
              </button>

              <button
                type="button"
                class="rd-btn sm"
                onClick={toggleCollapseAllTopLevel}
                title={allTopLevelCollapsed ? 'Expand all threads' : 'Collapse all top-level threads'}
              >
                {allTopLevelCollapsed ? 'Expand All' : 'Collapse All'}
              </button>

              <button
                type="button"
                class={`rd-btn sm${showSearch ? ' active' : ''}`}
                onClick={() => {
                  setShowSearch((v) => !v);
                  if (showSearch) setSearchQuery('');
                }}
                aria-label="Search comments"
              >
                🔍
              </button>
            </div>

            {showSearch && (
              <div style="padding: 8px 12px; background: var(--bg-elevated); border-bottom: 1px solid var(--border);">
                <input
                  type="search"
                  class="rd-input"
                  style="width: 100%;"
                  placeholder="Filter comments by keyword or author…"
                  value={searchQuery}
                  onInput={(e) => setSearchQuery((e.target as HTMLInputElement).value)}
                />
              </div>
            )}

            <div class="rd-comments-list">
              {loading && (
                <div class="rd-state">
                  <div>Loading comments…</div>
                </div>
              )}

              {error && (
                <div class="rd-state">
                  <div style="color: var(--nsfw);">{error}</div>
                </div>
              )}

              {!loading && !error && visibleComments.length === 0 && (
                <div class="rd-state">
                  <div>
                    {opOnly
                      ? 'No OP replies found in the loaded comments.'
                      : searchQuery
                      ? 'No comments match your search.'
                      : 'No comments loaded yet.'}
                  </div>
                </div>
              )}

              {visibleComments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  node={comment}
                  collapsedIds={collapsedIds}
                  loadingStubIds={loadingStubIds}
                  onToggleCollapse={toggleCollapse}
                  onLoadMoreStub={handleLoadMoreStub}
                />
              ))}

              {!opOnly && !searchQuery && topLevelMoreStubs.length > 0 && (
                <div class="rd-load-more" style="flex-direction: column; align-items: center; gap: 8px;">
                  {topLevelMoreStubs.map((stub) => (
                    <button
                      key={stub.id}
                      type="button"
                      class="rd-btn sm"
                      disabled={loadingStubIds.has(stub.id)}
                      onClick={() => handleLoadMoreStub(stub)}
                    >
                      {loadingStubIds.has(stub.id) ? 'Loading…' : stub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {visibleComments.length > 1 && (
            <div class="rd-jump-controls" aria-label="Jump between top-level comments">
              <button
                type="button"
                class="rd-jump-btn"
                onClick={() => jumpTopLevel('prev')}
                aria-label="Previous top-level comment"
              >
                ↑
              </button>
              <button
                type="button"
                class="rd-jump-btn"
                onClick={() => jumpTopLevel('next')}
                aria-label="Next top-level comment"
              >
                ↓
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
