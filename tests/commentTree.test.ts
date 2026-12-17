import { describe, expect, it } from 'vitest';
import {
  countDescendants,
  countOPComments,
  filterAutoMod,
  filterTreeBySearch,
  filterTreeForOP,
  spliceMoreComments,
} from '../src/commentTree';
import type { CommentNode } from '../src/types';

function makeComment(overrides: Partial<CommentNode> & { id: string }): CommentNode {
  return {
    author: 'user',
    score: 1,
    depth: 0,
    bodyHtml: '<p>hello</p>',
    bodyText: 'hello',
    isOP: false,
    isDeleted: false,
    isStickied: false,
    children: [],
    moreStubs: [],
    ...overrides,
  };
}

describe('commentTree utilities', () => {
  const tree: CommentNode[] = [
    makeComment({
      id: 'c1',
      author: 'AutoModerator',
      isStickied: true,
      bodyText: 'Please read the rules',
    }),
    makeComment({
      id: 'c2',
      author: 'questioner',
      bodyText: 'How does scroll persistence work?',
      children: [
        makeComment({
          id: 'c2_1',
          parentId: 'c2',
          depth: 1,
          author: 'eric',
          isOP: true,
          bodyText: 'It keeps the feed frozen and saves scrollTop + topPostId.',
        }),
        makeComment({
          id: 'c2_2',
          parentId: 'c2',
          depth: 1,
          author: 'random',
          bodyText: 'Unrelated reply',
        }),
      ],
    }),
    makeComment({
      id: 'c3',
      author: 'someone_else',
      bodyText: 'No OP replies in this branch',
    }),
  ];

  it('counts descendants and OP comments accurately', () => {
    expect(countDescendants(tree[1])).toBe(2);
    expect(countOPComments(tree, 'eric')).toBe(1);
  });

  it('filters tree for OP while preserving parent context and dropping unrelated branches', () => {
    const filtered = filterTreeForOP(tree, 'eric');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('c2');
    expect(filtered[0].isContextOnly).toBe(true);
    expect(filtered[0].children).toHaveLength(1);
    expect(filtered[0].children[0].id).toBe('c2_1');
    expect(filtered[0].children[0].isOP).toBe(true);
    expect(filtered[0].children[0].isContextOnly).toBe(false);
  });

  it('filters by search query with ancestor context', () => {
    const filtered = filterTreeBySearch(tree, 'scrollTop');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('c2');
    expect(filtered[0].children.map((c) => c.id)).toEqual(['c2_1']);
  });

  it('optionally hides AutoModerator', () => {
    expect(filterAutoMod(tree, true).map((c) => c.id)).toEqual(['c2', 'c3']);
    expect(filterAutoMod(tree, false).map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
  });

  it('splices newly loaded more-comments into the parent node without duplicates', () => {
    const withStub: CommentNode[] = [
      makeComment({
        id: 'p1',
        moreStubs: [{ id: 'stub1', src: '/svc/more', label: 'more', depth: 1, parentId: 'p1' }],
      }),
    ];
    const next = spliceMoreComments(
      withStub,
      'stub1',
      [makeComment({ id: 'new1', parentId: 'p1', depth: 1 })],
      'p1'
    );
    expect(next[0].children.map((c) => c.id)).toEqual(['new1']);
    expect(next[0].moreStubs).toHaveLength(0);
  });
});
