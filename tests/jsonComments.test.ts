import { describe, expect, it } from 'vitest';
import { spliceMoreComments } from '../src/commentTree';
import { parseJsonThreadResponse, parseMoreChildrenJson } from '../src/jsonParser';

describe('JSON thread & nested comment parsing', () => {
  it('preserves full multi-level nested replies and more stubs', () => {
    const sampleResponse = [
      {
        kind: 'Listing',
        data: {
          children: [
            {
              kind: 't3',
              data: {
                name: 't3_abc123',
                title: 'Test Thread',
                author: 'op_user',
                subreddit: 'test',
                permalink: '/r/test/comments/abc123/test_thread/',
                score: 42,
                num_comments: 10,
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
                name: 't1_c1',
                parent_id: 't3_abc123',
                author: 'alice',
                body: 'Top-level comment',
                score: 15,
                replies: {
                  kind: 'Listing',
                  data: {
                    children: [
                      {
                        kind: 't1',
                        data: {
                          name: 't1_c2',
                          parent_id: 't1_c1',
                          author: 'op_user',
                          is_submitter: true,
                          body: 'Nested reply depth 1',
                          score: 8,
                          replies: {
                            kind: 'Listing',
                            data: {
                              children: [
                                {
                                  kind: 't1',
                                  data: {
                                    name: 't1_c3',
                                    parent_id: 't1_c2',
                                    author: 'bob',
                                    body: 'Nested reply depth 2',
                                    score: 3,
                                    replies: '',
                                  },
                                },
                                {
                                  kind: 'more',
                                  data: {
                                    name: 't1__',
                                    id: '_',
                                    parent_id: 't1_c2',
                                    count: 0,
                                    children: [],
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
              },
            },
            {
              kind: 'more',
              data: {
                name: 't1_more1',
                parent_id: 't3_abc123',
                count: 5,
                children: ['c4', 'c5', 'c6'],
              },
            },
          ],
        },
      },
    ];

    const parsed = parseJsonThreadResponse(sampleResponse, undefined, 'best');
    expect(parsed).not.toBeNull();
    expect(parsed!.comments).toHaveLength(1);
    const top = parsed!.comments[0];
    expect(top.id).toBe('t1_c1');
    expect(top.depth).toBe(0);
    expect(top.children).toHaveLength(1);

    const depth1 = top.children[0];
    expect(depth1.id).toBe('t1_c2');
    expect(depth1.depth).toBe(1);
    expect(depth1.isOP).toBe(true);
    expect(depth1.children).toHaveLength(1);
    expect(depth1.children[0].id).toBe('t1_c3');
    expect(depth1.children[0].depth).toBe(2);

    // Continue-this-thread stub preserved on depth1
    expect(depth1.moreStubs).toHaveLength(1);
    expect(depth1.moreStubs[0].label).toContain('Continue this thread');
    expect(depth1.moreStubs[0].postPermalink).toBe('/r/test/comments/abc123/test_thread/');

    // Top-level more stub preserved
    expect(parsed!.topLevelMoreStubs).toHaveLength(1);
    expect(parsed!.topLevelMoreStubs[0].childrenIds).toEqual(['c4', 'c5', 'c6']);
    expect(parsed!.topLevelMoreStubs[0].linkId).toBe('t3_abc123');
  });

  it('reconstructs nested hierarchy from /api/morechildren.json flat things', () => {
    const moreResponse = {
      json: {
        data: {
          things: [
            {
              kind: 't1',
              data: {
                name: 't1_m1',
                parent_id: 't3_abc123',
                author: 'charlie',
                body: 'Loaded top comment',
                depth: 0,
              },
            },
            {
              kind: 't1',
              data: {
                name: 't1_m2',
                parent_id: 't1_m1',
                author: 'dana',
                body: 'Loaded nested reply',
                depth: 1,
              },
            },
          ],
        },
      },
    };

    const parsed = parseMoreChildrenJson(
      moreResponse,
      0,
      'op_user',
      't3_abc123',
      'best',
      '/r/test/comments/abc123/test_thread/'
    );
    expect(parsed.comments).toHaveLength(1);
    expect(parsed.comments[0].id).toBe('t1_m1');
    expect(parsed.comments[0].children).toHaveLength(1);
    expect(parsed.comments[0].children[0].id).toBe('t1_m2');
    expect(parsed.comments[0].children[0].depth).toBe(1);
  });

  it('recursively merges newly loaded nested replies into existing child nodes', () => {
    const existing = [
      {
        id: 't1_parent',
        author: 'alice',
        score: 10,
        depth: 0,
        bodyHtml: '<p>Parent</p>',
        bodyText: 'Parent',
        isOP: false,
        isDeleted: false,
        isStickied: false,
        children: [
          {
            id: 't1_child1',
            parentId: 't1_parent',
            author: 'bob',
            score: 5,
            depth: 1,
            bodyHtml: '<p>Child 1</p>',
            bodyText: 'Child 1',
            isOP: false,
            isDeleted: false,
            isStickied: false,
            children: [],
            moreStubs: [],
          },
        ],
        moreStubs: [
          {
            id: 'stub_1',
            src: '/api/morechildren.json',
            label: 'Load 2 more comments',
            depth: 1,
            parentId: 't1_parent',
          },
        ],
      },
    ];

    const incoming = [
      {
        id: 't1_child1',
        parentId: 't1_parent',
        author: 'bob',
        score: 5,
        depth: 1,
        bodyHtml: '<p>Child 1</p>',
        bodyText: 'Child 1',
        isOP: false,
        isDeleted: false,
        isStickied: false,
        children: [
          {
            id: 't1_grandchild',
            parentId: 't1_child1',
            author: 'carol',
            score: 3,
            depth: 2,
            bodyHtml: '<p>Deep reply</p>',
            bodyText: 'Deep reply',
            isOP: false,
            isDeleted: false,
            isStickied: false,
            children: [],
            moreStubs: [],
          },
        ],
        moreStubs: [],
      },
      {
        id: 't1_child2',
        parentId: 't1_parent',
        author: 'dave',
        score: 2,
        depth: 1,
        bodyHtml: '<p>Child 2</p>',
        bodyText: 'Child 2',
        isOP: false,
        isDeleted: false,
        isStickied: false,
        children: [],
        moreStubs: [],
      },
    ];

    const merged = spliceMoreComments(existing, 'stub_1', incoming, 't1_parent');
    expect(merged[0].moreStubs).toHaveLength(0);
    expect(merged[0].children).toHaveLength(2);
    expect(merged[0].children[0].id).toBe('t1_child1');
    expect(merged[0].children[0].children).toHaveLength(1);
    expect(merged[0].children[0].children[0].id).toBe('t1_grandchild');
    expect(merged[0].children[1].id).toBe('t1_child2');
  });

  it('builds slug-preserving and slugless comment subtree JSON URLs', async () => {
    const { buildCommentSubtreeJsonUrl } = await import('../src/fetcher');
    expect(
      buildCommentSubtreeJsonUrl('/r/nba/comments/1abcde/game_thread/', 't3_1abcde', 't1_xyz9', 'best')
    ).toBe('/r/nba/comments/1abcde/game_thread/xyz9.json?raw_json=1&limit=500&depth=10&sort=best');

    expect(
      buildCommentSubtreeJsonUrl('/r/nba/comments/1abcde/', 't3_1abcde', 'xyz9', 'top')
    ).toBe('/r/nba/comments/1abcde/_/xyz9.json?raw_json=1&limit=500&depth=10&sort=top');
  });
});
