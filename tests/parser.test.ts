import { describe, expect, it } from 'vitest';
import { buildFeedUrl, buildJsonFeedUrl, buildSearchJsonUrl } from '../src/fetcher';
import { parseJsonFeedListing, parseJsonThreadResponse } from '../src/jsonParser';
import { findFeedPartialUrls, parseHtml, parsePostsFromDocument, parseThreadFromDocument } from '../src/parser';
import { sanitizeRedditHtml } from '../src/sanitize';
import { parseSubredditListInput } from '../src/storage';
import { extractSubredditFromHref } from '../src/utils/links';

describe('extractSubredditFromHref & buildSearchJsonUrl', () => {
  it('extracts subreddit names from Reddit links while ignoring post permalinks and external links', () => {
    expect(extractSubredditFromHref('/r/nba')).toBe('nba');
    expect(extractSubredditFromHref('https://www.reddit.com/r/nba/top/')).toBe('nba');
    expect(extractSubredditFromHref('https://www.reddit.com/r/nba/comments/123/game_thread/')).toBeNull();
    expect(extractSubredditFromHref('https://example.com/r/nba')).toBeNull();
  });

  it('builds subreddit-scoped and global search JSON URLs', () => {
    expect(buildSearchJsonUrl('lakers', 'nba')).toBe(
      '/r/nba/search.json?q=lakers&raw_json=1&limit=25&sr_detail=1&sort=relevance&restrict_sr=1'
    );
    expect(buildSearchJsonUrl('swiftui')).toBe(
      '/search.json?q=swiftui&raw_json=1&limit=25&sr_detail=1&sort=relevance'
    );
  });
});

describe('parseSubredditListInput', () => {
  it('parses newline/comma lists, r/ prefixes, multireddit URLs, and JSON backups', () => {
    expect(parseSubredditListInput('r/apple, ios\nipad + https://www.reddit.com/r/swift/')).toEqual([
      'apple',
      'ios',
      'ipad',
      'swift',
    ]);
    expect(
      parseSubredditListInput(JSON.stringify({ preferences: { followedSubreddits: ['apple', 'mac'] } }))
    ).toEqual(['apple', 'mac']);
  });
});

describe('buildFeedUrl & buildJsonFeedUrl', () => {
  it('builds account Home feed URLs including Best and Top time ranges', () => {
    expect(buildFeedUrl({ kind: 'home' }, 'best')).toBe('/best/');
    expect(buildFeedUrl({ kind: 'home' }, 'hot')).toBe('/hot/');
    expect(buildFeedUrl({ kind: 'home' }, 'top_day')).toBe('/top/?t=day');
    expect(buildFeedUrl({ kind: 'home' }, 'top_year')).toBe('/top/?t=year');
    expect(buildFeedUrl({ kind: 'home' }, 'top_all')).toBe('/top/?t=all');
    expect(buildJsonFeedUrl({ kind: 'home' }, 'top_day')).toBe(
      '/top.json?raw_json=1&limit=25&sr_detail=1&t=day'
    );
  });

  it('builds subreddit and multireddit URLs', () => {
    expect(buildFeedUrl({ kind: 'subreddit', subreddit: 'apple' }, 'top_week')).toBe('/r/apple/top/?t=week');
    expect(buildFeedUrl({ kind: 'all_followed', subreddits: ['apple', 'ios'] }, 'hot')).toBe('/r/apple+ios/hot/');
  });
});

describe('jsonParser', () => {
  it('parses Reddit JSON feed listing, skips promoted posts, extracts subreddit icon, and filters tiny icon previews', () => {
    const listing = {
      kind: 'Listing',
      data: {
        after: 't3_next99',
        children: [
          { kind: 't3', data: { name: 't3_ad', title: 'Ad', permalink: '/r/a/1', promoted: true } },
          {
            kind: 't3',
            data: {
              name: 't3_ok1',
              title: 'Clean JSON Post',
              author: 'eric',
              subreddit: 'ipad',
              sr_detail: {
                community_icon: 'https://styles.redditmedia.com/t5_ipad/styles/communityIcon_abc.png?width=256',
              },
              permalink: '/r/ipad/comments/ok1/clean_json_post/',
              score: 321,
              num_comments: 42,
              created_utc: 1765900000,
              is_self: true,
              selftext: 'This is the text body preview for a self post.',
              selftext_html: '<p>Hello JSON</p>',
              thumbnail: 'https://styles.redditmedia.com/t5_ipad/styles/communityIcon_abc.png',
              preview: {
                images: [{ source: { url: 'https://example.com/tiny-logo.png', width: 120, height: 120 } }],
              },
            },
          },
        ],
      },
    };
    const page = parseJsonFeedListing(listing, (after) => `/hot.json?after=${after}`);
    expect(page?.posts).toHaveLength(1);
    expect(page?.posts[0]).toMatchObject({
      id: 't3_ok1',
      title: 'Clean JSON Post',
      subreddit: 'ipad',
      subredditIconUrl: 'https://styles.redditmedia.com/t5_ipad/styles/communityIcon_abc.png?width=256',
      bodyPreviewText: 'This is the text body preview for a self post.',
      score: 321,
      commentCount: 42,
      mediaUrls: [],
    });
    expect(page?.nextPageUrl).toBe('/hot.json?after=t3_next99');
  });

  it('extracts Reddit HLS video, fallback MP4, and GIF flags from JSON posts', () => {
    const listing = {
      kind: 'Listing',
      data: {
        children: [
          {
            kind: 't3',
            data: {
              name: 't3_vid1',
              title: 'Cool video',
              author: 'alice',
              subreddit: 'videos',
              permalink: '/r/videos/comments/vid1/cool_video/',
              is_video: true,
              secure_media: {
                reddit_video: {
                  hls_url: 'https://v.redd.it/abc/HLSPlaylist.m3u8?a=1&amp;b=2',
                  fallback_url: 'https://v.redd.it/abc/DASH_720.mp4',
                  is_gif: false,
                },
              },
            },
          },
          {
            kind: 't3',
            data: {
              name: 't3_gif1',
              title: 'Looping GIF',
              author: 'bob',
              subreddit: 'gifs',
              permalink: '/r/gifs/comments/gif1/looping_gif/',
              url_overridden_by_dest: 'https://i.imgur.com/demo.gifv',
            },
          },
        ],
      },
    };
    const page = parseJsonFeedListing(listing, (after) => `/hot.json?after=${after}`);
    expect(page?.posts).toHaveLength(2);
    expect(page?.posts[0]).toMatchObject({
      postType: 'video',
      videoHlsUrl: 'https://v.redd.it/abc/HLSPlaylist.m3u8?a=1&b=2',
      videoUrl: 'https://v.redd.it/abc/DASH_720.mp4',
      isGif: false,
    });
    expect(page?.posts[1]).toMatchObject({
      postType: 'video',
      videoUrl: 'https://i.imgur.com/demo.mp4',
      isGif: true,
    });
  });

  it('parses Reddit JSON thread with nested comments and OP flag', () => {
    const payload = [
      {
        kind: 'Listing',
        data: {
          children: [
            {
              kind: 't3',
              data: {
                name: 't3_p1',
                title: 'Post',
                author: 'op_user',
                subreddit: 'ios',
                permalink: '/r/ios/comments/p1/post/',
                score: 10,
                num_comments: 2,
                is_self: true,
              },
            },
          ],
        },
      },
      {
        kind: 'Listing',
        data: {
          children: [
            {
              kind: 't1',
              data: {
                name: 't1_root',
                author: 'asker',
                body: 'Question?',
                body_html: '<p>Question?</p>',
                score: 5,
                is_submitter: false,
                replies: {
                  kind: 'Listing',
                  data: {
                    children: [
                      {
                        kind: 't1',
                        data: {
                          name: 't1_reply',
                          parent_id: 't1_root',
                          author: 'op_user',
                          body: 'Answer!',
                          body_html: '<p>Answer!</p>',
                          score: 12,
                          is_submitter: true,
                          replies: '',
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ];

    const thread = parseJsonThreadResponse(payload);
    expect(thread?.comments).toHaveLength(1);
    expect(thread?.comments[0].children[0].isOP).toBe(true);
    expect(thread?.comments[0].children[0].bodyText).toBe('Answer!');
  });
});

describe('findFeedPartialUrls', () => {
  it('finds lazy-loaded shreddit feed partials', () => {
    const doc = parseHtml(
      `<shreddit-feed><faceplate-partial src="/svc/shreddit/feeds/home-feed?sort=HOT"></faceplate-partial></shreddit-feed>`
    );
    expect(findFeedPartialUrls(doc)).toEqual(['/svc/shreddit/feeds/home-feed?sort=HOT']);
  });
});

describe('sanitizeRedditHtml', () => {
  it('strips script tags and unsafe event handlers while preserving links and formatting', () => {
    const dirty =
      '<p onclick="alert(1)">Hello <strong>world</strong> <a href="/r/apple" onmouseover="x()">r/apple</a> <a href="javascript:alert(2)">bad</a></p><script>evil()</script>';
    const clean = sanitizeRedditHtml(dirty);
    expect(clean).toContain('<strong>world</strong>');
    expect(clean).toContain('href="https://www.reddit.com/r/apple"');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
  });
});

describe('parsePostsFromDocument', () => {
  it('parses organic shreddit-post items, skips ads/promoted posts, and finds nextPageUrl', () => {
    const html = `
      <main>
        <shreddit-ad-post id="t3_ad1" post-title="Buy our thing" permalink="/r/ads/1"></shreddit-ad-post>
        <shreddit-post id="t3_promo" promoted="" post-title="Promoted" permalink="/r/ads/2"></shreddit-post>
        <shreddit-post
          id="t3_abc123"
          post-title="SwiftUI on iPadOS"
          author="alice"
          subreddit-prefixed-name="r/apple"
          permalink="/r/apple/comments/abc123/swiftui_on_ipados/"
          score="420"
          comment-count="55"
          created-timestamp="2026-12-17T10:00:00Z"
          post-type="text"
        >
          <div slot="text-body"><p>Body text here</p></div>
        </shreddit-post>
        <faceplate-partial src="/svc/shreddit/community-more-posts/hot/?after=t3_abc123"></faceplate-partial>
      </main>
    `;

    const result = parsePostsFromDocument(parseHtml(html));
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0]).toMatchObject({
      id: 't3_abc123',
      title: 'SwiftUI on iPadOS',
      author: 'alice',
      subreddit: 'apple',
      score: 420,
      commentCount: 55,
      postType: 'text',
    });
    expect(result.posts[0].bodyHtml).toContain('Body text here');
    expect(result.nextPageUrl).toBe('/svc/shreddit/community-more-posts/hot/?after=t3_abc123');
  });

  it('deduplicates gallery-carousel backdrop and preview/i.redd.it variants to one image per slide', () => {
    const html = `
      <main>
        <shreddit-post
          id="t3_gal1"
          post-title="Trip photos"
          author="alice"
          subreddit-prefixed-name="r/pics"
          permalink="/r/pics/comments/gal1/trip_photos/"
          score="120"
          comment-count="10"
          post-type="gallery"
        >
          <gallery-carousel>
            <ul>
              <li>
                <img role="presentation" src="https://preview.redd.it/trip-photos-v0-abc111.jpg?width=640&auto=webp&s=1" />
                <img src="https://i.redd.it/abc111.jpg" />
              </li>
              <li>
                <img class="object-cover" src="https://preview.redd.it/trip-photos-v0-def222.jpeg?width=640&auto=webp&s=2" />
                <img src="https://preview.redd.it/def222.jpeg?width=1080&auto=webp&s=3" />
              </li>
            </ul>
          </gallery-carousel>
        </shreddit-post>
      </main>
    `;

    const result = parsePostsFromDocument(parseHtml(html));
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0].mediaUrls).toEqual([
      'https://i.redd.it/abc111.jpg',
      'https://preview.redd.it/def222.jpeg?width=1080&auto=webp&s=3',
    ]);
  });
});

describe('parseThreadFromDocument', () => {
  it('builds nested comment trees, marks OP, scopes deleted parent bodies properly, and captures more-comments stubs', () => {
    const html = `
      <main>
        <shreddit-post
          id="t3_post1"
          post-title="AMA about Safari extensions"
          author="eric"
          subreddit-prefixed-name="r/ios"
          permalink="/r/ios/comments/post1/ama/"
          score="100"
          comment-count="3"
          post-type="text"
        ></shreddit-post>

        <shreddit-comment thingid="t1_c1" author="[deleted]" is-author-deleted="true" depth="0" score="10">
          <shreddit-comment thingid="t1_c2" parentid="t1_c1" author="eric" depth="1" score="25">
            <div slot="comment"><p>OP reply to deleted parent</p></div>
          </shreddit-comment>
          <faceplate-partial src="/svc/shreddit/more-comments/r/ios/t3_post1/t1_c1">3 more replies</faceplate-partial>
        </shreddit-comment>
      </main>
    `;

    const thread = parseThreadFromDocument(parseHtml(html));
    expect(thread.post?.author).toBe('eric');
    expect(thread.comments).toHaveLength(1);

    const parent = thread.comments[0];
    expect(parent.id).toBe('t1_c1');
    expect(parent.isDeleted).toBe(true);
    // Crucial: deleted parent must NOT steal child's text
    expect(parent.bodyText).not.toContain('OP reply');
    expect(parent.moreStubs).toHaveLength(1);
    expect(parent.moreStubs[0].src).toContain('/svc/shreddit/more-comments/');

    expect(parent.children).toHaveLength(1);
    const child = parent.children[0];
    expect(child.id).toBe('t1_c2');
    expect(child.isOP).toBe(true);
    expect(child.bodyText).toBe('OP reply to deleted parent');
  });

  it('extracts POST method, hidden cursor input, and faceplate-number count from Shreddit more-comments partials', () => {
    const html = `
      <main>
        <shreddit-comment thingid="t1_a" author="alice" depth="0" score="12">
          <div slot="comment"><p>Top comment</p></div>
          <faceplate-partial src="/svc/shreddit/more-comments/AskAChinese/t3_1yol15f?sort=CONFIDENCE&amp;startingDepth=1" method="post">
            <input type="hidden" name="cursor" value="cursor_abc_123">
            <faceplate-number number="7"></faceplate-number> more replies
          </faceplate-partial>
        </shreddit-comment>
        <template>
          <shreddit-comment thingid="t1_tpl" author="bob" depth="0" score="4">
            <div slot="comment"><p>Inside template</p></div>
          </shreddit-comment>
        </template>
      </main>
    `;

    const thread = parseThreadFromDocument(parseHtml(html));
    expect(thread.comments).toHaveLength(2);
    expect(thread.comments[1].id).toBe('t1_tpl');
    expect(thread.comments[1].bodyText).toBe('Inside template');

    const stub = thread.comments[0].moreStubs[0];
    expect(stub).toBeDefined();
    expect(stub.method).toBe('POST');
    expect(stub.cursor).toBe('cursor_abc_123');
    expect(stub.label).toBe('7 more replies');
    expect(stub.parentId).toBe('t1_a');
    expect(stub.depth).toBe(1);
  });
});
