import { useState } from 'preact/hooks';
import type { Post } from '../types';
import { formatDisplayDomain, type ExternalVideoEmbed } from '../utils/embeds';
import { OfflineImg } from './OfflineImg';

export interface ExternalEmbedProps {
  embed: ExternalVideoEmbed;
  post: Post;
  inThread?: boolean;
  offlineMode?: boolean;
}

/**
 * Lightweight tap-to-play facade for external videos (YouTube, Vimeo, Streamable, Twitch).
 * Renders a crisp thumbnail with a play button (zero iframe scroll jank), and swaps in-place
 * to an inline embedded player when the user taps Play.
 */
export function ExternalEmbed({
  embed,
  post,
  inThread = false,
  offlineMode = false,
}: ExternalEmbedProps) {
  const [playing, setPlaying] = useState(false);
  const posterUrl = post.mediaUrls[0] || post.thumbnailUrl || embed.thumbnailUrl;
  const domain = formatDisplayDomain(embed.originalUrl, post.domain);

  return (
    <div
      class={`rd-embed-shell${inThread ? ' in-thread' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div class={`rd-embed-stage${embed.isVertical ? ' is-vertical' : ''}`}>
        {playing ? (
          <iframe
            class="rd-embed-iframe"
            src={embed.embedUrl}
            title={post.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            class="rd-embed-facade"
            onClick={(e) => {
              e.stopPropagation();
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

      <a
        class="rd-embed-footer"
        href={embed.originalUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
      >
        <span class="rd-embed-domain">{domain}</span>
        <span>Open {embed.provider} ↗</span>
      </a>
    </div>
  );
}

export interface ExternalLinkCardProps {
  post: Post;
  inThread?: boolean;
  offlineMode?: boolean;
}

/**
 * Rich external link preview card (thumbnail + domain + tap to open external site).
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
