import { describe, expect, it } from 'vitest';
import type { Post } from '../src/types';
import { isExternalLinkPost, parseExternalVideoEmbed } from '../src/utils/embeds';

function makePost(overrides: Partial<Post>): Post {
  return {
    id: 't3_abc123',
    title: 'Sample Post',
    author: 'tester',
    subreddit: 'technology',
    permalink: '/r/technology/comments/abc123/sample_post/',
    score: 100,
    commentCount: 25,
    postType: 'link',
    mediaUrls: [],
    isStickied: false,
    isNsfw: false,
    isSpoiler: false,
    ...overrides,
  };
}

describe('External video embeds & link post detection', () => {
  it('parses YouTube watch, youtu.be with timestamp, and Shorts URLs', () => {
    const watch = parseExternalVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(watch?.provider).toBe('YouTube');
    expect(watch?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&playsinline=1&rel=0');
    expect(watch?.thumbnailUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(watch?.isVertical).toBe(false);

    const shortLink = parseExternalVideoEmbed('https://youtu.be/dQw4w9WgXcQ?t=1m30s');
    expect(shortLink?.embedUrl).toContain('start=90');

    const shorts = parseExternalVideoEmbed('https://www.youtube.com/shorts/abcdefghijk');
    expect(shorts?.provider).toBe('YouTube');
    expect(shorts?.isVertical).toBe(true);
  });

  it('parses Vimeo, Streamable, and Twitch Clip URLs', () => {
    const vimeo = parseExternalVideoEmbed('https://vimeo.com/123456789');
    expect(vimeo?.provider).toBe('Vimeo');
    expect(vimeo?.embedUrl).toContain('player.vimeo.com/video/123456789');

    const streamable = parseExternalVideoEmbed('https://streamable.com/abc123');
    expect(streamable?.provider).toBe('Streamable');
    expect(streamable?.embedUrl).toBe('https://streamable.com/e/abc123?autoplay=1');

    const twitch = parseExternalVideoEmbed('https://clips.twitch.tv/FunClipSlugHere');
    expect(twitch?.provider).toBe('Twitch');
    expect(twitch?.embedUrl).toContain('clip=FunClipSlugHere');
  });

  it('distinguishes external news/article links from Reddit uploads and direct images', () => {
    const news = makePost({ contentHref: 'https://www.theverge.com/2026/12/article' });
    expect(isExternalLinkPost(news)).toBe(true);

    const redditImg = makePost({ contentHref: 'https://i.redd.it/photo.jpg', mediaUrls: ['https://i.redd.it/photo.jpg'] });
    expect(isExternalLinkPost(redditImg)).toBe(false);

    const directPng = makePost({ contentHref: 'https://example.com/pic.png' });
    expect(isExternalLinkPost(directPng)).toBe(false);

    const selfPost = makePost({ contentHref: 'https://www.reddit.com/r/technology/comments/abc123/sample_post/' });
    expect(isExternalLinkPost(selfPost)).toBe(false);
  });
});
