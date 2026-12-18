import { describe, expect, it } from 'vitest';
import { parseJsonPost } from '../src/jsonParser';
import { parsePostsFromDocument } from '../src/parser';
import { clampSplitPaneWidthPct } from '../src/storage';
import { extractPostFromHref } from '../src/utils/links';

describe('extractPostFromHref', () => {
  it('parses full www.reddit.com post URLs and comment permalinks', () => {
    expect(
      extractPostFromHref('https://www.reddit.com/r/technology/comments/abc123/cool_post/')
    ).toEqual({
      id: 't3_abc123',
      subreddit: 'technology',
      permalink: '/r/technology/comments/abc123/cool_post/',
    });

    expect(
      extractPostFromHref('https://old.reddit.com/r/nba/comments/xyz789/game_thread/def456/?context=3')
    ).toEqual({
      id: 't3_xyz789',
      subreddit: 'nba',
      permalink: '/r/nba/comments/xyz789/game_thread/',
    });
  });

  it('parses redd.it short links and root /comments/ links', () => {
    expect(extractPostFromHref('https://redd.it/ab12cd')).toEqual({
      id: 't3_ab12cd',
      subreddit: '',
      permalink: '/comments/ab12cd/',
    });
    expect(extractPostFromHref('/comments/ab12cd/some_slug/')).toEqual({
      id: 't3_ab12cd',
      subreddit: '',
      permalink: '/comments/ab12cd/some_slug/',
    });
  });

  it('ignores non-Reddit URLs and subreddit root URLs', () => {
    expect(extractPostFromHref('https://example.com/r/nba/comments/abc123/')).toBeNull();
    expect(extractPostFromHref('https://www.reddit.com/r/nba/')).toBeNull();
  });
});

describe('gallery & carousel media filtering', () => {
  it('skips tiny icons and failed items in JSON gallery_data while keeping full-res images', () => {
    const post = parseJsonPost({
      name: 't3_gal1',
      title: 'Photo dump',
      subreddit: 'pics',
      author: 'tester',
      permalink: '/r/pics/comments/gal1/photo_dump/',
      is_gallery: true,
      gallery_data: {
        items: [
          { media_id: 'icon_item' },
          { media_id: 'failed_item' },
          { media_id: 'good_1' },
          { media_id: 'good_2' },
        ],
      },
      media_metadata: {
        icon_item: {
          status: 'valid',
          s: { u: 'https://preview.redd.it/small.png?auto=webp', x: 64, y: 64 },
        },
        failed_item: {
          status: 'failed',
          s: { u: 'https://preview.redd.it/broken.jpg', x: 1000, y: 1000 },
        },
        good_1: {
          status: 'valid',
          s: { u: 'https://i.redd.it/photo1.jpg', x: 1920, y: 1080 },
        },
        good_2: {
          status: 'valid',
          p: [
            { u: 'https://preview.redd.it/photo2.jpg?width=320', x: 320, y: 240 },
            { u: 'https://preview.redd.it/photo2.jpg?width=1080', x: 1080, y: 810 },
          ],
        },
      },
    });

    expect(post).not.toBeNull();
    expect(post!.mediaUrls).toEqual([
      'https://i.redd.it/photo1.jpg',
      'https://preview.redd.it/photo2.jpg?width=1080',
    ]);
  });

  it('picks highest-res srcset candidate and ignores blurred backdrops and header avatars in HTML parser', () => {
    const html = `
      <shreddit-post id="t3_html1" post-title="Gallery Test" subreddit-name="pics" author="alice" permalink="/r/pics/comments/html1/gallery_test/">
        <img src="https://styles.redditmedia.com/t5_abc/styles/communityIcon_123.png" alt="r/pics icon" />
        <div slot="post-media-container">
          <gallery-carousel>
            <img class="bg-blur" src="https://preview.redd.it/pic1.jpg?width=320&blur=40" />
            <img
              src="https://preview.redd.it/pic1.jpg?width=320"
              srcset="https://preview.redd.it/pic1.jpg?width=320 320w, https://preview.redd.it/pic1.jpg?width=1080 1080w"
            />
            <img
              src="https://preview.redd.it/pic2.jpg?width=640"
              srcset="https://preview.redd.it/pic2.jpg?width=640 640w, https://preview.redd.it/pic2.jpg?width=2160 2160w"
            />
          </gallery-carousel>
        </div>
      </shreddit-post>
    `;

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const page = parsePostsFromDocument(doc);
    expect(page.posts).toHaveLength(1);
    expect(page.posts[0].mediaUrls).toEqual([
      'https://preview.redd.it/pic1.jpg?width=1080',
      'https://preview.redd.it/pic2.jpg?width=2160',
    ]);
  });

  it('clamps splitPaneWidthPct to 28..70', () => {
    expect(clampSplitPaneWidthPct(10)).toBe(28);
    expect(clampSplitPaneWidthPct(95)).toBe(70);
    expect(clampSplitPaneWidthPct(52.4)).toBe(52);
    expect(clampSplitPaneWidthPct(undefined)).toBe(46);
  });

  it('converts bare Reddit image links in comments into inline <img> tags', async () => {
    const { sanitizeRedditHtml } = await import('../src/sanitize');
    const html = sanitizeRedditHtml(
      '<p>Look at this:</p><p><a href="https://preview.redd.it/cat123.jpeg?width=640&amp;auto=webp">https://preview.redd.it/cat123.jpeg?width=640&amp;auto=webp</a></p>'
    );
    expect(html).toContain('<img');
    expect(html).toContain('class="rd-inline-img"');
    expect(html).toContain('https://preview.redd.it/cat123.jpeg?width=640');
  });
});
