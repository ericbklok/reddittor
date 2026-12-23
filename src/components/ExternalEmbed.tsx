import { useEffect, useRef, useState } from 'preact/hooks';
import type { Post } from '../types';
import { buildEmbedPlaybackUrl, formatDisplayDomain, type ExternalVideoEmbed } from '../utils/embeds';
import { OfflineImg } from './OfflineImg';

export interface ExternalEmbedProps {
  embed: ExternalVideoEmbed;
  post: Post;
  inThread?: boolean;
  offlineMode?: boolean;
  autoPlayOnScroll?: boolean;
  muteAll?: boolean;
  onToggleMuteAll?: () => void;
  onToggleAutoPlay?: () => void;
}

/**
 * Embedded external video player (YouTube, Vimeo, Streamable, Twitch) with scroll autoplay
 * (muted on iOS Safari so browser autoplay succeeds) and global Mute + Autoplay toggles.
 */
export function ExternalEmbed({
  embed,
  post,
  inThread = false,
  offlineMode = false,
  autoPlayOnScroll = true,
  muteAll = false,
  onToggleMuteAll,
  onToggleAutoPlay,
}: ExternalEmbedProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  // In the right column (inThread), start paused so the left column keeps playing uninterrupted
  const [playing, setPlaying] = useState(false);
  const [autoStarted, setAutoStarted] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const posterUrl = post.mediaUrls[0] || post.thumbnailUrl || embed.thumbnailUrl;
  const domain = formatDisplayDomain(embed.originalUrl, post.domain);

  useEffect(() => {
    if (!playing) {
      setIframeLoaded(false);
    }
  }, [playing]);

  useEffect(() => {
    if (inThread) {
      setPlaying(false);
      setAutoStarted(false);
      return;
    }

    if (!autoPlayOnScroll) {
      if (autoStarted) {
        setPlaying(false);
        setAutoStarted(false);
      }
      return;
    }

    const el = stageRef.current;
    if (!el) return;

    const checkEmbedVisibility = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const inPlayZone = rect.bottom > 40 && rect.top < vh * 0.68;
      const outOfView = rect.bottom <= 0 || rect.top >= vh || rect.top >= vh * 0.78;
      if (inPlayZone) {
        setPlaying(true);
        setAutoStarted(true);
      } else if (outOfView) {
        setPlaying(false);
        setAutoStarted(false);
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(() => checkEmbedVisibility(), {
            threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
          })
        : null;
    observer?.observe(el);

    let scrollTimer: number | null = null;
    const onScrollCheck = () => {
      if (scrollTimer !== null) return;
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        checkEmbedVisibility();
      }, 120);
    };
    const scrollParent = el.closest('.rd-scroll');
    window.addEventListener('scroll', onScrollCheck, { passive: true });
    scrollParent?.addEventListener('scroll', onScrollCheck, { passive: true });

    checkEmbedVisibility();

    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScrollCheck);
      scrollParent?.removeEventListener('scroll', onScrollCheck);
      observer?.disconnect();
    };
  }, [autoPlayOnScroll, inThread, post.id]);

  // iOS Safari requires muted=1 for autoplay without a user gesture; manual taps honor global muteAll
  const iframeSrc = buildEmbedPlaybackUrl(embed, autoStarted ? true : muteAll);

  return (
    <div
      class={`rd-embed-shell${inThread ? ' in-thread' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div ref={stageRef} class={`rd-embed-stage${embed.isVertical ? ' is-vertical' : ''}`}>
        {playing ? (
          <>
            <iframe
              key={iframeSrc}
              class="rd-embed-iframe"
              src={iframeSrc}
              title={post.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setIframeLoaded(true)}
            />
            {posterUrl && (
              <OfflineImg
                class={`rd-video-poster${iframeLoaded ? ' ready' : ''}`}
                src={posterUrl}
                preferOffline={offlineMode}
                alt=""
              />
            )}
          </>
        ) : (
          <button
            type="button"
            class="rd-embed-facade"
            onClick={(e) => {
              e.stopPropagation();
              setAutoStarted(false);
              setPlaying(true);
            }}
            aria-label={`Play ${embed.provider} video inline`}
          >
            {posterUrl && (
              <OfflineImg
                class="rd-embed-poster"
                src={posterUrl}
                preferOffline={offlineMode}
                alt=""
                loading="lazy"
              />
            )}
            <span class="rd-embed-play-circle" aria-hidden="true">
              ▶
            </span>
            <span class="rd-embed-provider-pill">{embed.provider}</span>
          </button>
        )}
      </div>

      <div class="rd-embed-footer" onClick={(e) => e.stopPropagation()}>
        <a
          class="rd-embed-footer-link"
          href={embed.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="rd-embed-domain">{domain}</span>
          <span>Open ↗</span>
        </a>
        <div class="rd-embed-actions">
          {onToggleMuteAll && (
            <button
              type="button"
              class="rd-timeline-play"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMuteAll();
              }}
              title={muteAll ? 'All videos muted (tap to unmute)' : 'Tap to mute all videos'}
              aria-label={muteAll ? 'Unmute all videos' : 'Mute all videos'}
            >
              {muteAll ? '🔇' : '🔊'}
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
      </div>
    </div>
  );
}

export interface ExternalLinkCardProps {
  post: Post;
  inThread?: boolean;
  offlineMode?: boolean;
}

/**
 * Rich external link preview card (crisp 88x88 thumbnail on left + domain + tap to open external site).
 */
export function ExternalLinkCard({
  post,
  inThread = false,
  offlineMode = false,
}: ExternalLinkCardProps) {
  const href = post.contentHref;
  if (!href) return null;
  const thumbUrl = post.mediaUrls[0] || post.thumbnailUrl;
  const domain = formatDisplayDomain(href, post.domain);

  return (
    <a
      class={`rd-ext-card${inThread ? ' in-thread' : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      {thumbUrl && (
        <div class="rd-ext-thumb-wrap">
          <OfflineImg
            class="rd-ext-thumb"
            src={thumbUrl}
            preferOffline={offlineMode}
            alt=""
            loading="lazy"
            onError={(e) => {
              const wrap = (e.currentTarget as HTMLElement).closest('.rd-ext-thumb-wrap') as HTMLElement | null;
              if (wrap) wrap.style.display = 'none';
            }}
          />
        </div>
      )}
      <div class="rd-ext-body">
        <div class="rd-ext-domain">
          <span>🌐 {domain}</span>
          <span>↗</span>
        </div>
        <div class="rd-ext-url">{href.replace(/^https?:\/\/(www\.)?/i, '')}</div>
      </div>
    </a>
  );
}
