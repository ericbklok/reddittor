import { useEffect, useRef, useState } from 'preact/hooks';
import type { Post } from '../types';
import { useTapGuard } from '../utils/touch';
import {
  getSavedVideoProgress,
  handoffFeedToThread,
  handoffThreadToFeed,
  hasLiveFeedVideo,
  isThreadVideoPlaying,
  registerFeedVideo,
  registerThreadVideo,
  saveVideoProgress,
  unregisterFeedVideo,
  unregisterThreadVideo,
} from '../utils/videoSync';

export interface MediaPlayerProps {
  post: Post;
  muteAll: boolean;
  onToggleMuteAll?: () => void;
  onToggleAutoPlay?: () => void;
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
  onToggleMuteAll,
  onToggleAutoPlay,
  autoPlayOnScroll = true,
  showTimeline = true,
  inThread = false,
}: MediaPlayerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPausedRef = useRef(false);
  const programmaticPauseRef = useRef(false);
  const inZoneRef = useRef(false);
  const [shouldMountVideo, setShouldMountVideo] = useState(inThread);
  const [showControls, setShowControls] = useState(false);
  const showControlsRef = useRef(false);
  showControlsRef.current = showControls;
  const [isPaused, setIsPaused] = useState(true);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const isGif = Boolean(post.isGif);
  const effectiveMuted = isGif || muteAll;
  const effectiveMutedRef = useRef(effectiveMuted);
  effectiveMutedRef.current = effectiveMuted;

  const startThreadVideoWithHandoff = (el: HTMLVideoElement) => {
    // If the user explicitly starts the right-column video, hand off from the left-column video
    // so there is never duplicate audio and playback continues from the live timestamp.
    if (inThread) {
      const snapshot = handoffFeedToThread(post.id);
      if (snapshot && snapshot.time > 0.15) {
        try {
          if (el.readyState >= 1 && Math.abs(el.currentTime - snapshot.time) > 0.3) {
            el.currentTime = snapshot.time;
          }
        } catch {
          // ignore
        }
      }
    }
    el.muted = effectiveMutedRef.current;
    void el.play().catch(() => {
      if (!el.muted) {
        el.defaultMuted = true;
        el.muted = true;
        el.setAttribute('muted', '');
        void el.play().catch(() => {});
      }
    });
  };

  const videoTap = useTapGuard((e) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!showControls) {
      setShowControls(true);
      if (el && el.paused) {
        userPausedRef.current = false;
        startThreadVideoWithHandoff(el);
      }
    } else {
      setShowControls(false);
    }
  });

  // Reset decoded-frame flag when switching to a different video post
  useEffect(() => {
    setHasFirstFrame(false);
  }, [post.id]);

  // Proximity-mount <video> only when within ±900px of the viewport.
  // iOS/iPadOS Safari has a strict hardware AVPlayer decoder limit — unmounting far
  // off-screen <video> elements frees decoder slots so videos ALWAYS autoplay reliably.
  useEffect(() => {
    if (inThread) {
      setShouldMountVideo(true);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;

    const checkImmediate = () => {
      const rect = stage.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 900;
      if (rect.bottom > -900 && rect.top < vh + 900) {
        setShouldMountVideo(true);
      }
    };
    checkImmediate();

    if (typeof IntersectionObserver === 'undefined') {
      setShouldMountVideo(true);
      return;
    }

    const proxObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setShouldMountVideo(true);
        } else {
          setShouldMountVideo(false);
          setHasFirstFrame(false);
          setIsPaused(true);
        }
      },
      { rootMargin: '900px 0px 900px 0px', threshold: 0 }
    );
    proxObserver.observe(stage);
    return () => proxObserver.disconnect();
  }, [inThread, post.id]);

  // Immediately sync muted state on mounted video elements
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = effectiveMuted;
    if (effectiveMuted) {
      el.defaultMuted = true;
      el.setAttribute('muted', '');
    } else {
      el.removeAttribute('muted');
    }
  }, [effectiveMuted, shouldMountVideo]);

  // Register video instance and handle reliable scroll-triggered autoplay in the feed.
  useEffect(() => {
    if (!shouldMountVideo) return;
    const el = videoRef.current;
    if (!el) return;

    // Ensure WebKit/iOS Safari sees both DOM attributes and JS property for inline autoplay
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', 'true');
    if (effectiveMutedRef.current) {
      el.defaultMuted = true;
      el.muted = true;
      el.setAttribute('muted', '');
    }

    let loadKicked = false;
    const tryPlay = () => {
      if (!el.isConnected) return;
      if (el.readyState === 0 && !loadKicked) {
        loadKicked = true;
        try {
          el.load();
        } catch {
          // ignore
        }
      }
      el.muted = effectiveMutedRef.current;
      if (el.muted) {
        el.defaultMuted = true;
        el.setAttribute('muted', '');
      }
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          if (!el.isConnected) return;
          // iOS Safari blocks unmuted autoplay without a direct tap gesture: fall back to muted play
          if (!el.muted) {
            el.defaultMuted = true;
            el.muted = true;
            el.setAttribute('muted', '');
            void el.play().catch(() => {});
          }
        });
      }
    };

    if (inThread) {
      registerThreadVideo(post.id, el);
      const feedVideoAlive = hasLiveFeedVideo(post.id);

      // When transitioning to two-column mode from the feed, keep the video playing
      // uninterrupted in the left column (leave the right-column copy paused until tapped).
      if (!feedVideoAlive && (autoPlayOnScroll || isGif)) {
        const saved = getSavedVideoProgress(post.id);
        const resumeTime = saved && saved.time > 0.15 ? saved.time : 0;
        let appliedSeek = false;
        const applyResume = () => {
          if (resumeTime > 0 && !appliedSeek) {
            try {
              if (el.readyState >= 1) {
                const clamped =
                  Number.isFinite(el.duration) && el.duration > 0
                    ? Math.min(resumeTime, Math.max(0, el.duration - 0.1))
                    : resumeTime;
                if (Math.abs(el.currentTime - clamped) > 0.25) {
                  el.currentTime = clamped;
                }
                appliedSeek = true;
              }
            } catch {
              // ignore
            }
          }
          if (el.paused && !userPausedRef.current) {
            tryPlay();
          }
        };
        el.addEventListener('loadedmetadata', applyResume);
        el.addEventListener('canplay', applyResume);
        applyResume();
        if (el.paused) tryPlay();

        return () => {
          el.removeEventListener('loadedmetadata', applyResume);
          el.removeEventListener('canplay', applyResume);
          const finalTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
          const wasPlaying = !el.paused && !el.ended;
          unregisterThreadVideo(post.id, el);
          if (finalTime > 0.15) {
            handoffThreadToFeed(post.id, finalTime, wasPlaying);
          }
          if (!el.paused) {
            programmaticPauseRef.current = true;
            el.pause();
          }
        };
      }

      return () => {
        const finalTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
        const wasPlaying = !el.paused && !el.ended;
        unregisterThreadVideo(post.id, el);
        // Only sync back to feed if the user actually played the right-column video
        if (finalTime > 0.15) {
          handoffThreadToFeed(post.id, finalTime, wasPlaying);
        }
        if (!el.paused) {
          programmaticPauseRef.current = true;
          el.pause();
        }
      };
    }

    // Feed card video
    registerFeedVideo(post.id, el);

    // Restore saved timestamp if this video was previously unmounted off-screen
    const saved = getSavedVideoProgress(post.id);
    if (saved && saved.time > 0.15) {
      const onFeedMeta = () => {
        try {
          if (Math.abs(el.currentTime - saved.time) > 0.3) {
            el.currentTime = saved.time;
          }
        } catch {
          // ignore
        }
      };
      if (el.readyState >= 1) onFeedMeta();
      else el.addEventListener('loadedmetadata', onFeedMeta, { once: true });
    }

    if (!autoPlayOnScroll && !isGif) {
      inZoneRef.current = false;
      return () => {
        unregisterFeedVideo(post.id, el);
      };
    }

    const attemptAutoPlay = () => {
      if (!inZoneRef.current || userPausedRef.current || isThreadVideoPlaying(post.id)) return;
      if (el.paused) {
        tryPlay();
      }
    };

    // Deterministic viewport geometry check:
    // Start playing as soon as the video reaches slightly below screen center (top < 68% of viewport)
    // and keep playing until it scrolls out of view, regardless of any other videos playing.
    const checkAndSyncPlayback = () => {
      const stage = stageRef.current;
      if (!stage || !el.isConnected) return;
      const rect = stage.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const inPlayZone = rect.bottom > 40 && rect.top < vh * 0.68;
      const completelyOut = rect.bottom <= 0 || rect.top >= vh;
      inZoneRef.current = inPlayZone;

      if (inPlayZone) {
        attemptAutoPlay();
      } else if (completelyOut || rect.top >= vh * 0.78 || rect.bottom <= 20) {
        if (!el.paused) {
          saveVideoProgress(post.id, el.currentTime, true);
          programmaticPauseRef.current = true;
          el.pause();
        }
        if (completelyOut) {
          userPausedRef.current = false;
          setShowControls(false);
        }
      }
    };

    // Retry play whenever Safari finishes loading metadata or frames while in zone
    el.addEventListener('loadedmetadata', attemptAutoPlay);
    el.addEventListener('loadeddata', attemptAutoPlay);
    el.addEventListener('canplay', attemptAutoPlay);

    // Observe stage visibility AND listen to throttled scroll events (handles Shadow DOM + split-pane + momentum scroll)
    const stage = stageRef.current;
    const observer =
      stage && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(() => checkAndSyncPlayback(), {
            threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
          })
        : null;
    if (observer && stage) {
      observer.observe(stage);
    }

    let scrollTimer: number | null = null;
    const onScrollCheck = () => {
      if (scrollTimer !== null) return;
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        checkAndSyncPlayback();
      }, 110);
    };
    const scrollParent = stage?.closest('.rd-scroll') ?? null;
    window.addEventListener('scroll', onScrollCheck, { passive: true });
    scrollParent?.addEventListener('scroll', onScrollCheck, { passive: true });

    // Immediate check on mount + next frame
    checkAndSyncPlayback();
    const rafId = requestAnimationFrame(checkAndSyncPlayback);

    return () => {
      inZoneRef.current = false;
      cancelAnimationFrame(rafId);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScrollCheck);
      scrollParent?.removeEventListener('scroll', onScrollCheck);
      el.removeEventListener('loadedmetadata', attemptAutoPlay);
      el.removeEventListener('loadeddata', attemptAutoPlay);
      el.removeEventListener('canplay', attemptAutoPlay);
      observer?.disconnect();
      unregisterFeedVideo(post.id, el);
      if (!el.paused) {
        saveVideoProgress(post.id, el.currentTime, true);
        programmaticPauseRef.current = true;
        el.pause();
      }
    };
  }, [post.id, autoPlayOnScroll, isGif, inThread, shouldMountVideo]);

  const hasSources = Boolean(post.videoHlsUrl || post.videoUrl);
  if (!hasSources) return null;

  const handleFullscreen = (e: MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    if (el.paused) {
      startThreadVideoWithHandoff(el);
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
      startThreadVideoWithHandoff(el);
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
    const nextMuted = !muteAll;
    const el = videoRef.current;
    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && el.paused && !inThread) {
        userPausedRef.current = false;
        void el.play().catch(() => {});
      }
    }
    onToggleMuteAll?.();
  };

  const stageAspectRatio =
    post.videoWidth && post.videoHeight && post.videoWidth > 0 && post.videoHeight > 0
      ? `${post.videoWidth} / ${post.videoHeight}`
      : '16 / 9';

  return (
    <div
      class={`rd-video-shell${inThread ? ' in-thread' : ''}`}
      onClick={inThread ? (e) => e.stopPropagation() : undefined}
    >
      <div ref={stageRef} class="rd-video-stage" style={`aspect-ratio: ${stageAspectRatio};`}>
        {shouldMountVideo && (
          <video
            ref={videoRef}
            class={inThread ? 'rd-thread-video' : 'rd-card-video'}
            controls={showControls}
            playsInline
            webkit-playsinline="true"
            muted={effectiveMuted}
            loop={isGif}
            preload="auto"
            onTouchStart={inThread ? videoTap.onTouchStart : undefined}
            onTouchMove={inThread ? videoTap.onTouchMove : undefined}
            onClick={inThread ? videoTap.onClick : undefined}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget as HTMLVideoElement;
              if (Number.isFinite(el.duration)) setDuration(el.duration);
            }}
            onPlaying={() => {
              setIsPaused(false);
              userPausedRef.current = false;
              if (!hasFirstFrame) setHasFirstFrame(true);
            }}
            onDurationChange={(e) => {
              const el = e.currentTarget as HTMLVideoElement;
              if (Number.isFinite(el.duration)) setDuration(el.duration);
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget as HTMLVideoElement;
              setCurrentTime(el.currentTime);
              if (!hasFirstFrame && el.currentTime > 0.01) {
                setHasFirstFrame(true);
              }
              if (el.currentTime > 0.15) {
                saveVideoProgress(post.id, el.currentTime, !el.paused && !el.ended);
              }
              if (duration === 0 && Number.isFinite(el.duration) && el.duration > 0) {
                setDuration(el.duration);
              }
            }}
            onPause={() => {
              setIsPaused(true);
              if (programmaticPauseRef.current) {
                programmaticPauseRef.current = false;
              } else if (showControlsRef.current) {
                // Only treat native pause as a manual user pause when native controls are visible;
                // avoids Safari audio-session interruptions poisoning future autoplay.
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
        )}

        {post.videoPosterUrl && (
          <img
            class={`rd-video-poster${hasFirstFrame ? ' ready' : ''}`}
            src={post.videoPosterUrl}
            alt=""
            aria-hidden="true"
            decoding="async"
          />
        )}

        {!showTimeline && !showControls && onToggleAutoPlay && (
          <button
            type="button"
            class="rd-media-expand-btn"
            style={`right: ${isGif ? 48 : 88}px; font-size: 11px; font-weight: 700;${
              autoPlayOnScroll ? ' border-color: var(--accent); color: var(--accent);' : ' opacity: 0.72;'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleAutoPlay();
            }}
            title={
              autoPlayOnScroll
                ? 'Autoplay ON globally (tap to disable)'
                : 'Autoplay OFF globally (tap to enable)'
            }
            aria-label={autoPlayOnScroll ? 'Disable video autoplay globally' : 'Enable video autoplay globally'}
          >
            Auto
          </button>
        )}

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
          {onToggleAutoPlay && (
            <button
              type="button"
              class={`rd-autoplay-pill${autoPlayOnScroll ? ' active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleAutoPlay();
              }}
              title={
                autoPlayOnScroll
                  ? 'Autoplay ON globally (tap to disable)'
                  : 'Autoplay OFF globally (tap to enable)'
              }
              aria-label={autoPlayOnScroll ? 'Disable video autoplay globally' : 'Enable video autoplay globally'}
            >
              Auto
            </button>
          )}
        </div>
      )}
    </div>
  );
}
