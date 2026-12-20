import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  countOPComments,
  countTotalComments,
  filterAutoMod,
  filterTreeBySearch,
  filterTreeForOP,
  findNextMoreStub,
  spliceMoreComments,
} from '../commentTree';
import { getDebugLogText } from '../debugLog';
import { fetchMoreComments, fetchThread } from '../fetcher';
import { getThreadFromCache, saveThreadToCache } from '../offlineCache';
import type { CommentNode, CommentSort, MoreCommentsStub, Post } from '../types';
import { formatRelativeTime, formatScore } from '../utils/format';
import { isExternalLinkPost, parseExternalVideoEmbed } from '../utils/embeds';
import { extractPostFromHref, extractSubredditFromHref, type RedditPostLinkRef } from '../utils/links';
import { sharePostLink } from '../utils/share';
import { notifyScrollActivity, useDoubleTapGuard } from '../utils/touch';
import { CommentItem } from './CommentItem';
import { ExternalEmbed, ExternalLinkCard } from './ExternalEmbed';
import { GalleryCarousel } from './GalleryCarousel';
import { MediaPlayer } from './MediaPlayer';
import { OfflineImg } from './OfflineImg';

export interface ThreadViewProps {
  post: Post | null;
  hideAutoMod: boolean;
  muteAll: boolean;
  autoPlayVideos: boolean;
  showVideoTimeline: boolean;
  offlineMode: boolean;
  offlineCacheMaxMB: number;
  isSaved: boolean;
  onToggleMuteAll: () => void;
  onToggleAutoPlay: () => void;
  onToggleSavePost: (post: Post) => void;
  onNavigateSubreddit: (subreddit: string) => void;
  onOpenPostLink: (ref: RedditPostLinkRef) => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
  onCacheUpdated: () => void;
  onClose: () => void;
}

const COMMENT_SORTS: Array<{ value: CommentSort; label: string }> = [
  { value: 'best', label: 'Best' },
  { value: 'top', label: 'Top' },
  { value: 'new', label: 'New' },
  { value: 'qa', label: 'Q&A' },
  { value: 'controversial', label: 'Controversial' },
];

const MAX_AUTO_MORE_BATCHES = 4;

export function ThreadView({
  post,
  hideAutoMod,
  muteAll,
  autoPlayVideos,
  showVideoTimeline,
  offlineMode,
  offlineCacheMaxMB,
  isSaved,
  onToggleMuteAll,
  onToggleAutoPlay,
  onToggleSavePost,
  onNavigateSubreddit,
  onOpenPostLink,
  onOpenLightbox,
  onCacheUpdated,
  onClose,
}: ThreadViewProps) {
  const [fullPost, setFullPost] = useState<Post | null>(post);
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [topLevelMoreStubs, setTopLevelMoreStubs] = useState<MoreCommentsStub[]>([]);
  const [sort, setSort] = useState<CommentSort>('best');
  const [loading, setLoading] = useState(false);
  const [autoLoadingMore, setAutoLoadingMore] = useState(false);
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
    setAutoLoadingMore(false);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    if (!post) {
      setComments([]);
      setTopLevelMoreStubs([]);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const preferOffline =
      offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false);

    const load = async () => {
      if (preferOffline) {
        const cached = await getThreadFromCache(post.id);
        if (controller.signal.aborted) return;
        if (cached) {
          setFullPost(cached.data.post ?? post);
          setComments(cached.data.comments);
          setTopLevelMoreStubs(cached.data.topLevelMoreStubs);
          setLoading(false);
          return;
        }
        setComments([]);
        setTopLevelMoreStubs([]);
        setError('This thread has not been downloaded for offline viewing yet.');
        setLoading(false);
        return;
      }

      try {
        const data = await fetchThread(post, sort, controller.signal);
        if (controller.signal.aborted) return;
        const resolvedPost = data.post ?? post;
        let currentComments = data.comments;
        let currentTopStubs = data.topLevelMoreStubs;
        setFullPost(resolvedPost);
        setComments(currentComments);
        setTopLevelMoreStubs(currentTopStubs);
        setLoading(false);

        // Passively cache initial thread for offline reading
        void saveThreadToCache(post.id, sort, data, offlineCacheMaxMB).then(() => {
          onCacheUpdated();
        });

        // Auto-expand extra batches (up to 4 for JSON /api/morechildren, up to 8 for Shreddit HTML partials)
        let nextStub = findNextMoreStub(currentComments, currentTopStubs);
        if (nextStub && !controller.signal.aborted) {
          setAutoLoadingMore(true);
          let batches = 0;
          const isShredditPartial = nextStub.src.includes('/svc/shreddit/more-comments/');
          const maxBatches = isShredditPartial ? 8 : MAX_AUTO_MORE_BATCHES;
          const batchDelayMs = isShredditPartial ? 250 : 600;
          const attemptedStubIds = new Set<string>();
          while (nextStub && batches < maxBatches && !controller.signal.aborted) {
            if (attemptedStubIds.has(nextStub.id)) break;
            attemptedStubIds.add(nextStub.id);
            batches += 1;
            try {
              const { comments: fetched, moreStubs } = await fetchMoreComments(
                nextStub,
                resolvedPost.author,
                controller.signal,
                false
              );
              if (controller.signal.aborted) break;
              if (fetched.length > 0) {
                if (!nextStub.parentId) {
                  currentComments = spliceMoreComments(currentComments, nextStub.id, fetched, undefined);
                  currentTopStubs = [
                    ...moreStubs.filter((s) => !s.parentId),
                    ...currentTopStubs.filter((s) => s.id !== nextStub!.id),
                  ];
                } else {
                  currentComments = spliceMoreComments(
                    currentComments,
                    nextStub.id,
                    fetched,
                    nextStub.parentId,
                    moreStubs
                  );
                }
                setComments(currentComments);
                setTopLevelMoreStubs(currentTopStubs);
              }
            } catch {
              // Stop auto-expanding on network/rate-limit error; manual buttons remain
              break;
            }
            nextStub = findNextMoreStub(currentComments, currentTopStubs);
            if (nextStub && !controller.signal.aborted) {
              await new Promise((r) => window.setTimeout(r, batchDelayMs));
            }
          }
          if (!controller.signal.aborted) {
            setAutoLoadingMore(false);
            void saveThreadToCache(
              post.id,
              sort,
              { post: resolvedPost, comments: currentComments, topLevelMoreStubs: currentTopStubs },
              offlineCacheMaxMB
            ).then(() => onCacheUpdated());
          }
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        // Fallback to cached thread if network failed
        const cached = await getThreadFromCache(post.id);
        if (controller.signal.aborted) return;
        if (cached) {
          setFullPost(cached.data.post ?? post);
          setComments(cached.data.comments);
          setTopLevelMoreStubs(cached.data.topLevelMoreStubs);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load comments.');
        }
        setLoading(false);
      }
    };

    void load();
    return () => controller.abort();
  }, [post?.id, sort, offlineMode]);

  const opAuthor = fullPost?.author ?? post?.author;

  const opCount = useMemo(() => countOPComments(comments, opAuthor), [comments, opAuthor]);
  const loadedCommentCount = useMemo(() => countTotalComments(comments), [comments]);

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

  const [stubNotice, setStubNotice] = useState<string | null>(null);

  const handleLoadMoreStub = async (stub: MoreCommentsStub) => {
    setStubNotice(null);
    setLoadingStubIds((prev) => new Set(prev).add(stub.id));
    try {
      const { comments: fetched, moreStubs, errorNote } = await fetchMoreComments(
        stub,
        opAuthor,
        undefined,
        true
      );
      if (fetched.length === 0 && moreStubs.length === 0) {
        if (errorNote) setStubNotice(errorNote);
        return;
      }
      if (!stub.parentId) {
        setComments((prev) => spliceMoreComments(prev, stub.id, fetched, undefined));
        setTopLevelMoreStubs((prev) => [
          ...moreStubs.filter((s) => !s.parentId),
          ...prev.filter((s) => s.id !== stub.id),
        ]);
      } else {
        setComments((prev) => spliceMoreComments(prev, stub.id, fetched, stub.parentId, moreStubs));
      }
    } catch {
      setStubNotice('Could not load more replies — tap again to retry.');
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
    if (target && target.closest('pre, table, input, select, textarea, .rd-carousel')) {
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
      if (dy > 8 && dy >= Math.abs(dx) * 0.7) {
        start.locked = 'v';
      } else if (dx > 24 && dx > dy * 2.2) {
        start.locked = 'h';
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
    if (start.locked === 'h' && dx > 80 && dx > dy * 1.5) {
      onClose();
    }
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
    setDragX(0);
  };

  const activePost = fullPost ?? post;
  const [shareCopied, setShareCopied] = useState(false);

  const handleShareActivePost = async () => {
    if (!activePost) return;
    const res = await sharePostLink(activePost);
    if (res === 'copied') {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    }
  };

  const threadImgTap = useDoubleTapGuard(() => {
    if (activePost && activePost.mediaUrls.length > 0) {
      onOpenLightbox(activePost.mediaUrls, 0, activePost.title);
    }
  });

  // Intercept clicks on inline comment images, r/subreddit links, or Reddit post links
  const handleContentLinkClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const inlineImg = target?.closest('img.rd-inline-img') as HTMLImageElement | null;
    if (inlineImg && inlineImg.src) {
      e.preventDefault();
      e.stopPropagation();
      onOpenLightbox([inlineImg.src], 0, activePost?.title || 'Image');
      return;
    }
    const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    const postRef = extractPostFromHref(href);
    if (postRef) {
      e.preventDefault();
      e.stopPropagation();
      onOpenPostLink(postRef);
      return;
    }
    const sub = extractSubredditFromHref(href);
    if (sub) {
      e.preventDefault();
      e.stopPropagation();
      onNavigateSubreddit(sub);
    }
  };

  const handleThreadScroll = () => {
    notifyScrollActivity();
  };

  return (
    <section
      class={`rd-thread-pane${activePost ? ' open' : ''}`}
      aria-label="Post and Comments"
      style={dragX > 0 ? `transform: translateX(${dragX}px); transition: none;` : undefined}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onClick={handleContentLinkClick}
    >
      {!activePost ? (
        <div class="rd-state" style="margin: auto;">
          <div style="font-size: 16px; font-weight: 600;">Select a post to read</div>
          <div>Your feed position stays locked on the left.</div>
        </div>
      ) : (
        <>
          <div class="rd-thread-header-wrap">
            <div class="rd-thread-header-inner">
              <header class="rd-header">
                <button type="button" class="rd-btn sm" onClick={onClose} aria-label="Back to feed">
                  ← Back
                </button>
                <button
                  type="button"
                  class="rd-header-title-btn"
                  onClick={() => onNavigateSubreddit(activePost.subreddit)}
                  title={`Jump to r/${activePost.subreddit}`}
                >
                  r/{activePost.subreddit}
                </button>
                <button
                  type="button"
                  class={`rd-btn sm${isSaved ? ' active' : ''}`}
                  onClick={() => onToggleSavePost(activePost)}
                  title={isSaved ? 'Remove bookmark' : 'Save post locally'}
                  aria-label={isSaved ? 'Remove bookmark' : 'Save post locally'}
                >
                  {isSaved ? '★' : '☆'}
                </button>
                <button
                  type="button"
                  class={`rd-btn sm${shareCopied ? ' active' : ''}`}
                  onClick={handleShareActivePost}
                  title="Share link"
                  aria-label="Share link"
                >
                  {shareCopied ? '✓' : 'Share'}
                </button>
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
            </div>
          </div>

          <div class="rd-scroll" ref={scrollRef} onScroll={handleThreadScroll}>
            <article class="rd-thread-post">
              <div class="rd-post-meta">
                <button
                  type="button"
                  class="rd-sub-pill"
                  onClick={() => onNavigateSubreddit(activePost.subreddit)}
                  title={`Jump to r/${activePost.subreddit}`}
                >
                  {activePost.subredditIconUrl ? (
                    <img class="rd-sub-icon" src={activePost.subredditIconUrl} alt="" loading="lazy" />
                  ) : (
                    <span class="rd-sub-icon-fallback">{activePost.subreddit.slice(0, 1) || 'r'}</span>
                  )}
                  <span>r/{activePost.subreddit}</span>
                </button>
                <span>u/{activePost.author}</span>
                {activePost.createdTimestamp && (
                  <span>· {formatRelativeTime(activePost.createdTimestamp)}</span>
                )}
                <span>· ▲ {formatScore(activePost.score)}</span>
                {activePost.flair && <span class="rd-badge">{activePost.flair}</span>}
              </div>

              <h1 class="rd-thread-title">{activePost.title}</h1>

              {(() => {
                const hasNativeVideo = Boolean(activePost.videoHlsUrl || activePost.videoUrl);
                const extEmbed = !hasNativeVideo ? parseExternalVideoEmbed(activePost.contentHref) : null;
                const isExtLink = !hasNativeVideo && !extEmbed && isExternalLinkPost(activePost);

                if (hasNativeVideo) {
                  return (
                    <MediaPlayer
                      post={activePost}
                      muteAll={muteAll}
                      onToggleMuteAll={onToggleMuteAll}
                      onToggleAutoPlay={onToggleAutoPlay}
                      autoPlayOnScroll={autoPlayVideos}
                      showTimeline={showVideoTimeline}
                      inThread
                    />
                  );
                }
                if (extEmbed) {
                  return (
                    <ExternalEmbed
                      embed={extEmbed}
                      post={activePost}
                      inThread
                      offlineMode={offlineMode}
                      autoPlayOnScroll={autoPlayVideos}
                      muteAll={muteAll}
                      onToggleMuteAll={onToggleMuteAll}
                      onToggleAutoPlay={onToggleAutoPlay}
                    />
                  );
                }
                if (isExtLink) {
                  return (
                    <ExternalLinkCard
                      post={activePost}
                      inThread
                      offlineMode={offlineMode}
                    />
                  );
                }
                return (
                  <>
                    {activePost.mediaUrls.length > 1 && (
                      <GalleryCarousel
                        images={activePost.mediaUrls}
                        title={activePost.title}
                        inThread
                        offlineMode={offlineMode}
                        onOpenLightbox={onOpenLightbox}
                      />
                    )}

                    {activePost.mediaUrls.length === 1 && (
                      <div class="rd-card-media" style="margin: 10px 0;">
                        <OfflineImg
                          class="rd-media-img"
                          src={activePost.mediaUrls[0]}
                          preferOffline={offlineMode}
                          alt=""
                          loading="lazy"
                          style="cursor: zoom-in;"
                          onTouchStart={threadImgTap.onTouchStart}
                          onTouchMove={threadImgTap.onTouchMove}
                          onClick={threadImgTap.onClick}
                        />
                        <button
                          type="button"
                          class="rd-media-expand-btn"
                          aria-label="View photo fullscreen"
                          title="View photo fullscreen"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenLightbox(activePost.mediaUrls, 0, activePost.title);
                          }}
                        >
                          ⤢
                        </button>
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
                );
              })()}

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
              <button
                type="button"
                class="rd-btn sm ghost"
                onClick={() => {
                  const text = getDebugLogText() || 'No comment fetches logged yet.';
                  setStubNotice(text);
                }}
                title="Show comment fetch debug log"
                aria-label="Show comment fetch debug log"
              >
                Log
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

            {stubNotice && (
              <div
                style="padding: 10px 12px; background: var(--bg-card); border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: var(--nsfw);"
              >
                <pre style="margin: 0; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; max-height: 140px; overflow-y: auto; color: var(--text);">
                  {stubNotice}
                </pre>
                <div style="display: flex; gap: 8px;">
                  <button
                    type="button"
                    class="rd-btn sm primary"
                    onClick={() => {
                      const text = getDebugLogText() || stubNotice;
                      void navigator.clipboard?.writeText(text);
                    }}
                  >
                    Copy Debug Log
                  </button>
                  <button
                    type="button"
                    class="rd-btn sm"
                    onClick={() => setStubNotice(null)}
                  >
                    Dismiss
                  </button>
                </div>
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

              {autoLoadingMore && (
                <div class="rd-load-more" style="color: var(--text-muted); font-size: 12.5px;">
                  Loading all comments… ({loadedCommentCount} loaded)
                </div>
              )}

              {!autoLoadingMore && !opOnly && !searchQuery && topLevelMoreStubs.length > 0 && (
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
