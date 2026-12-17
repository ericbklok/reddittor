import { useEffect, useRef } from 'preact/hooks';
import type { Post } from '../types';

export interface MediaPlayerProps {
  post: Post;
  muteAll: boolean;
  inThread?: boolean;
}

export function MediaPlayer({ post, muteAll, inThread = false }: MediaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isGif = Boolean(post.isGif);
  const effectiveMuted = isGif || muteAll;

  // Immediately sync muted state on mounted video elements when Mute All toggles
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = effectiveMuted;
  }, [effectiveMuted]);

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
        autoPlay={isGif}
        preload={isGif ? 'auto' : 'metadata'}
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
