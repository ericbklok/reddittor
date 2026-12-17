import { useEffect, useRef, useState } from 'preact/hooks';
import type { Post } from '../types';
import { useTapGuard } from '../utils/touch';

export interface MediaPlayerProps {
  post: Post;
  muteAll: boolean;
  autoPlayOnScroll?: boolean;
  showTimeline?: boolean;
  inThread?: boolean;
}

function formatVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MediaPlayer({
  post,
  muteAll,
  autoPlayOnScroll = true,
  showTimeline = true,
  inThread = false,
}: MediaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPausedRef = useRef(false);
  const programmaticPauseRef = useRef(false);
  const [showControls, setShowControls] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [localMuted, setLocalMuted] = useState<boolean | null>(null);

  const isGif = Boolean(post.isGif);
  const effectiveMuted = isGif ? true : localMuted !== null ? localMuted : muteAll;

  // Reset per-video override whenever the global Mute All toggle changes
  useEffect(() => {
    setLocalMuted(null);
  }, [muteAll]);

  const videoTap = useTapGuard((e) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!showControls) {
      setShowControls(true);
      if (el && el.paused) {
        el.muted = effectiveMuted;
        void el.play().catch(() => {});
      }
    } else {
      setShowControls(false);
    }
  });

  // Immediately sync muted state on mounted video elements
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = effectiveMuted;
  }, [effectiveMuted]);

  // Auto-play when scrolled into view (>= 55% visible) and auto-pause when scrolled away
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (inThread) {
      if (autoPlayOnScroll || isGif) {
        el.muted = effectiveMuted;
        void el.play().catch(() => {
          if (!el.muted) {
            el.muted = true;
            void el.play().catch(() => {});
          }
        });
      }
      return;
    }

    if (!autoPlayOnScroll && !isGif) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;

        if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
          if (!userPausedRef.current && el.paused) {
            el.muted = effectiveMuted;
            void el.play().catch(() => {
              if (!el.muted) {
                el.muted = true;
                void el.play().catch(() => {});
              }
            });
          }
        } else if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
          if (!el.paused) {
            programmaticPauseRef.current = true;
            el.pause();
          }
          if (!entry.isIntersecting) {
            userPausedRef.current = false;
            setShowControls(false);
          }
        }
      },
      { threshold: [0, 0.25, 0.55] }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (!el.paused) {
        programmaticPauseRef.current = true;
        el.pause();
      }
    };
  }, [autoPlayOnScroll, isGif, inThread, effectiveMuted]);

  const hasSources = Boolean(post.videoHlsUrl || post.videoUrl);
  if (!hasSources) return null;

  const handleFullscreen = (e: MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    if (el.paused) {
      el.muted = effectiveMuted;
      void el.play().catch(() => {});
    }
    if (typeof el.webkitEnterFullscreen === 'function') {
      try {
        el.webkitEnterFullscreen();
        return;
      } catch {
        // fall through to standard API
      }
    }
    if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const handleTogglePlay = (e: MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      userPausedRef.current = false;
      el.muted = effectiveMuted;
      void el.play().catch(() => {
        if (!el.muted) {
          el.muted = true;
          void el.play().catch(() => {});
        }
      });
    } else {
      userPausedRef.current = true;
      el.pause();
    }
  };

  const handleSeek = (e: Event) => {
    e.stopPropagation();
    const el = videoRef.current;
    const next = Number((e.target as HTMLInputElement).value);
    if (el && Number.isFinite(next)) {
      el.currentTime = next;
      setCurrentTime(next);
    }
  };

  const handleToggleMute = (e: MouseEvent) => {
    e.stopPropagation();
    if (isGif) return;
    const nextMuted = !effectiveMuted;
    setLocalMuted(nextMuted);
    const el = videoRef.current;
    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && el.paused) {
        userPausedRef.current = false;
        void el.play().catch(() => {});
      }
    }
  };

  const stageAspectRatio =
    post.videoWidth && post.videoHeight && post.videoWidth > 0 && post.videoHeight > 0
      ? `${post.videoWidth} / ${post.videoHeight}`
      : '16 / 9';

  return (
    <div
      class={`rd-video-shell${inThread ? ' in-thread' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="rd-video-stage" style={`aspect-ratio: ${stageAspectRatio};`}>
        <video
          ref={videoRef}
          class={inThread ? 'rd-thread-video' : 'rd-card-video'}
          poster={post.videoPosterUrl}
          controls={showControls}
          playsInline
          webkit-playsinline="true"
          muted={effectiveMuted}
          loop={isGif}
          preload="metadata"
          onTouchStart={videoTap.onTouchStart}
          onTouchMove={videoTap.onTouchMove}
          onClick={videoTap.onClick}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget as HTMLVideoElement;
            if (Number.isFinite(el.duration)) setDuration(el.duration);
          }}
          onDurationChange={(e) => {
            const el = e.currentTarget as HTMLVideoElement;
            if (Number.isFinite(el.duration)) setDuration(el.duration);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget as HTMLVideoElement;
            setCurrentTime(el.currentTime);
            if (duration === 0 && Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          onPause={() => {
            setIsPaused(true);
            if (programmaticPauseRef.current) {
              programmaticPauseRef.current = false;
            } else {
              userPausedRef.current = true;
            }
          }}
          onPlay={() => {
            setIsPaused(false);
            userPausedRef.current = false;
          }}
        >
          {/* Prefer HLS (.m3u8) first: iOS/iPadOS Safari plays HLS natively WITH audio */}
          {post.videoHlsUrl && (
            <source src={post.videoHlsUrl} type="application/vnd.apple.mpegurl" />
          )}
          {post.videoUrl && <source src={post.videoUrl} type="video/mp4" />}
        </video>

        {!isGif && !showTimeline && !showControls && (
          <button
            type="button"
            class="rd-media-expand-btn"
            style="right: 48px;"
            onClick={handleToggleMute}
            title={effectiveMuted ? 'Unmute video' : 'Mute video'}
            aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
          >
            {effectiveMuted ? '🔇' : '🔊'}
          </button>
        )}

        <button
          type="button"
          class="rd-media-expand-btn"
          onClick={handleFullscreen}
          title="View video fullscreen"
          aria-label="View video fullscreen"
        >
          ⤢
        </button>

        {isGif && !showControls && (
          <span class="rd-media-pill" style="pointer-events: none;">
            GIF
          </span>
        )}
      </div>

      {showTimeline && !showControls && (
        <div class="rd-video-timeline" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            class="rd-timeline-play"
            onClick={handleTogglePlay}
            aria-label={isPaused ? 'Play video' : 'Pause video'}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
          <input
            type="range"
            class="rd-timeline-range"
            min={0}
            max={duration > 0 ? duration : 1}
            step={0.1}
            value={Math.min(currentTime, duration > 0 ? duration : 1)}
            aria-label="Video timeline"
            onInput={handleSeek}
          />
          <span class="rd-timeline-time">
            {formatVideoTime(currentTime)}
            {duration > 0 ? ` / ${formatVideoTime(duration)}` : ''}
          </span>
          {!isGif && (
            <button
              type="button"
              class="rd-timeline-play"
              onClick={handleToggleMute}
              title={effectiveMuted ? 'Unmute video' : 'Mute video'}
              aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
            >
              {effectiveMuted ? '🔇' : '🔊'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
