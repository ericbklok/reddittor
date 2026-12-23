import { useEffect, useRef, useState } from 'preact/hooks';
import type { Post } from '../types';
import { AUTOPLAY_THRESHOLDS, feedAutoplayCoordinator } from '../utils/autoplayCoordinator';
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
  const [playing, setPlaying] = useState(Boolean(inThread && autoPlayOnScroll));
  const [autoStarted, setAutoStarted] = useState(Boolean(inThread && autoPlayOnScroll));
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const posterUrl = post.mediaUrls[0] || post.thumbnailUrl || embed.thumbnailUrl;
  const domain = formatDisplayDomain(embed.originalUrl, post.domain);
  const coordId = `feed-embed:${post.id}`;

  useEffect(() => {
    if (!playing) {
      setIframeLoaded(false);
    }
  }, [playing]);

  useEffect(() => {
    if (!autoPlayOnScroll) {
      if (autoStarted) {
        setPlaying(false);
        setAutoStarted(false);
      }
      return;
    }

    if (inThread) {
      setPlaying(true);
      setAutoStarted(true);
      return;
    }

    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    feedAutoplayCoordinator.register({
      id: coordId,
      ratio: 0,
      eligible: true,
      play: () => {
        setPlaying(true);
        setAutoStarted(true);
      },
      pause: () => {
        setPlaying(false);
        setAutoStarted(false);
      },
    });

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
        feedAutoplayCoordinator.updateVisibility(coordId, ratio, true);
      },
      { threshold: AUTOPLAY_THRESHOLDS }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      feedAutoplayCoordinator.unregister(coordId);
    };
  }, [autoPlayOnScroll, inThread, coordId]);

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
              if (!inThread) {
                feedAutoplayCoordinator.claimManualPlay(coordId);
              }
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
