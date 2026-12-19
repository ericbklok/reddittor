import type { Post } from '../types';

export interface ExternalVideoEmbed {
  provider: 'YouTube' | 'Vimeo' | 'Streamable' | 'Twitch';
  embedUrl: string;
  originalUrl: string;
  thumbnailUrl?: string;
  isVertical?: boolean;
}

function parseYouTubeStartSeconds(raw: string | null): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  const match = raw.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  if (!match) return null;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const total = h * 3600 + m * 60 + s;
  return total > 0 ? total : null;
}

/**
 * Detect embeddable external video URLs (YouTube, Vimeo, Streamable, Twitch Clips).
 */
export function parseExternalVideoEmbed(rawUrl?: string | null): ExternalVideoEmbed | null {
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'https://www.reddit.com');
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const path = parsed.pathname;

  // YouTube (watch, youtu.be, shorts, live, embed)
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let videoId: string | null = null;
    let isVertical = false;
    if (host === 'youtu.be') {
      videoId = path.replace(/^\/+/, '').split('/')[0] || null;
    } else if (path === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else {
      const shortsMatch = path.match(/^\/shorts\/([A-Za-z0-9_-]{6,})/);
      const liveMatch = path.match(/^\/live\/([A-Za-z0-9_-]{6,})/);
      const embedMatch = path.match(/^\/embed\/([A-Za-z0-9_-]{6,})/);
      if (shortsMatch) {
        videoId = shortsMatch[1];
        isVertical = true;
      } else if (liveMatch) {
        videoId = liveMatch[1];
      } else if (embedMatch) {
        videoId = embedMatch[1];
      }
    }

    if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      const startSec = parseYouTubeStartSeconds(
        parsed.searchParams.get('t') || parsed.searchParams.get('start')
      );
      const qs = new URLSearchParams({
        autoplay: '1',
        playsinline: '1',
        rel: '0',
      });
      if (startSec) qs.set('start', String(startSec));
      return {
        provider: 'YouTube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${qs.toString()}`,
        originalUrl: parsed.href,
        thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
        isVertical,
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/^\/(?:video\/)?(\d{5,})/);
    if (match) {
      return {
        provider: 'Vimeo',
        embedUrl: `https://player.vimeo.com/video/${match[1]}?autoplay=1&playsinline=1`,
        originalUrl: parsed.href,
      };
    }
  }

  // Streamable
  if (host === 'streamable.com') {
    const match = path.match(/^\/(?:e\/)?([A-Za-z0-9]{4,16})\/?$/);
    if (match) {
      return {
        provider: 'Streamable',
        embedUrl: `https://streamable.com/e/${encodeURIComponent(match[1])}?autoplay=1`,
        originalUrl: parsed.href,
      };
    }
  }

  // Twitch Clips
  if (host === 'clips.twitch.tv' || host === 'twitch.tv') {
    const slug =
      host === 'clips.twitch.tv'
        ? path.replace(/^\/+/, '').split('/')[0]
        : path.match(/^\/[^/]+\/clip\/([A-Za-z0-9_-]+)/)?.[1];
    if (slug && /^[A-Za-z0-9_-]{6,}$/.test(slug)) {
      const parentHost =
        typeof window !== 'undefined' && window.location.hostname
          ? window.location.hostname
          : 'www.reddit.com';
      return {
        provider: 'Twitch',
        embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(slug)}&parent=${encodeURIComponent(parentHost)}&autoplay=true`,
        originalUrl: parsed.href,
      };
    }
  }

  return null;
}

const DIRECT_IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|avif)(\?|$)/i;
const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|gifv)(\?|$)/i;

/**
 * Returns true if the post primarily links to an external website (news site, blog, YouTube, etc.)
 * rather than being a Reddit self-post, gallery, or direct image/video upload.
 */
export function isExternalLinkPost(post: Post): boolean {
  const href = post.contentHref;
  if (!href) return false;
  if (post.videoHlsUrl || post.videoUrl) return false;
  if (post.mediaUrls.length > 1) return false;

  let parsed: URL;
  try {
    parsed = new URL(href, 'https://www.reddit.com');
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (
    host === 'reddit.com' ||
    host.endsWith('.reddit.com') ||
    host === 'redd.it' ||
    host === 'i.redd.it' ||
    host === 'v.redd.it' ||
    host === 'preview.redd.it'
  ) {
    return false;
  }

  if (DIRECT_IMAGE_EXT_RE.test(parsed.pathname) || DIRECT_VIDEO_EXT_RE.test(parsed.pathname)) {
    return false;
  }

  return true;
}

export function formatDisplayDomain(rawUrl: string, fallbackDomain?: string): string {
  try {
    const parsed = new URL(rawUrl, 'https://www.reddit.com');
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return fallbackDomain || rawUrl;
  }
}

/**
 * Append provider-specific mute query parameter so iOS Safari permits inline iframe autoplay.
 */
export function buildEmbedPlaybackUrl(embed: ExternalVideoEmbed, muted: boolean): string {
  try {
    const u = new URL(embed.embedUrl);
    if (embed.provider === 'YouTube') {
      u.searchParams.set('mute', muted ? '1' : '0');
    } else if (embed.provider === 'Vimeo' || embed.provider === 'Streamable') {
      u.searchParams.set('muted', muted ? '1' : '0');
    } else if (embed.provider === 'Twitch') {
      u.searchParams.set('muted', muted ? 'true' : 'false');
    }
    return u.toString();
  } catch {
    return embed.embedUrl;
  }
}
