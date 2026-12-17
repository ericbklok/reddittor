import { useEffect, useRef } from 'preact/hooks';
import type { Post } from '../types';

export interface MediaPlayerProps {
  post: Post;
  muteAll: boolean;
  autoPlayOnScroll?: boolean;
  inThread?: boolean;
}

export function MediaPlayer({
  post,
  muteAll,
  autoPlayOnScroll = true,
  inThread = false,
}: MediaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPausedRef = useRef(false);
  const programmaticPauseRef = useRef(false);
  const isGif = Boolean(post.isGif);
  const effectiveMuted = isGif || muteAll;

  // Immediately sync muted state on mounted video elements when Mute All toggles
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
          // If iOS Safari blocks unmuted autoplay, retry muted so playback still starts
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
              // iOS Safari requires muted for scroll-triggered autoplay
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
          // Reset manual pause once scrolled completely off screen
          if (!entry.isIntersecting) {
            userPausedRef.current = false;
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

  return (
    <div
      class={inThread ? 'rd-thread-video-wrap' : 'rd-card-media'}
      onClick={(e) => e.stopPropagation()}
    >
      <video
        ref={videoRef}
        class={inThread ? 'rd-thread-video' : 'rd-card-video'}
        poster={post.videoPosterUrl}
        controls
        playsInline
        webkit-playsinline="true"
        muted={effectiveMuted}
        loop={isGif}
        preload="metadata"
        onPause={() => {
          if (programmaticPauseRef.current) {
            programmaticPauseRef.current = false;
          } else {
            userPausedRef.current = true;
          }
        }}
        onPlay={() => {
          userPausedRef.current = false;
        }}
      >
        {/* Prefer HLS (.m3u8) first: iOS/iPadOS Safari plays HLS natively WITH audio */}
        {post.videoHlsUrl && (
          <source src={post.videoHlsUrl} type="application/vnd.apple.mpegurl" />
        )}
        {post.videoUrl && <source src={post.videoUrl} type="video/mp4" />}
      </video>
      {isGif && <span class="rd-media-pill" style="pointer-events: none;">GIF</span>}
    </div>
  );
}
