import { describe, expect, it } from 'vitest';
import { buildFeedUrl } from '../src/fetcher';
import { parseHtml, parsePostsFromDocument, parseThreadFromDocument } from '../src/parser';
import { sanitizeRedditHtml } from '../src/sanitize';

describe('buildFeedUrl', () => {
  it('builds account Home feed URLs including Best and Top time ranges', () => {
    expect(buildFeedUrl({ kind: 'home' }, 'best')).toBe('/best/');
    expect(buildFeedUrl({ kind: 'home' }, 'hot')).toBe('/hot/');
    expect(buildFeedUrl({ kind: 'home' }, 'top_day')).toBe('/top/?t=day');
    expect(buildFeedUrl({ kind: 'home' }, 'top_year')).toBe('/top/?t=year');
    expect(buildFeedUrl({ kind: 'home' }, 'top_all')).toBe('/top/?t=all');
  });

  it('builds subreddit and multireddit URLs', () => {
    expect(buildFeedUrl({ kind: 'subreddit', subreddit: 'apple' }, 'top_week')).toBe('/r/apple/top/?t=week');
    expect(buildFeedUrl({ kind: 'all_followed', subreddits: ['apple', 'ios'] }, 'hot')).toBe('/r/apple+ios/hot/');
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
});
