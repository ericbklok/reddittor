import type { CommentNode } from './types';

/**
 * Count all descendants (children, grandchildren, etc.) of a comment node.
 */
export function countDescendants(node: CommentNode): number {
  let count = 0;
  for (const child of node.children) {
    count += 1 + countDescendants(child);
  }
  return count;
}

/**
 * Count total comments in a forest.
 */
export function countTotalComments(nodes: CommentNode[]): number {
  let total = 0;
  for (const node of nodes) {
    total += 1 + countDescendants(node);
  }
  return total;
}

/**
 * Determine whether a comment is written by the OP.
 */
export function isCommentByOP(node: CommentNode, opAuthor?: string): boolean {
  if (node.isOP) return true;
  if (!opAuthor || opAuthor === '[deleted]') return false;
  return node.author.toLowerCase() === opAuthor.toLowerCase();
}

/**
 * Count how many comments in the tree were written by the OP.
 */
export function countOPComments(nodes: CommentNode[], opAuthor?: string): number {
  let total = 0;
  for (const node of nodes) {
    if (isCommentByOP(node, opAuthor)) total += 1;
    total += countOPComments(node.children, opAuthor);
  }
  return total;
}

/**
 * Filter a comment tree to show ONLY OP comments plus their ancestor chain
 * (so the reader always sees the parent comment/question that OP is replying to).
 * Non-OP ancestors are marked with `isContextOnly: true`.
 */
export function filterTreeForOP(nodes: CommentNode[], opAuthor?: string): CommentNode[] {
  const result: CommentNode[] = [];

  for (const node of nodes) {
    const isOP = isCommentByOP(node, opAuthor);
    const filteredChildren = filterTreeForOP(node.children, opAuthor);

    if (isOP || filteredChildren.length > 0) {
      result.push({
        ...node,
        isOP,
        isContextOnly: !isOP,
        children: filteredChildren,
        moreStubs: [],
      });
    }
  }

  return result;
}

/**
 * Filter a comment tree by search query (case-insensitive substring match on
 * comment text or author), preserving ancestor chains for context.
 */
export function filterTreeBySearch(nodes: CommentNode[], rawQuery: string): CommentNode[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return nodes;

  const result: CommentNode[] = [];
  for (const node of nodes) {
    const matchesSelf =
      node.bodyText.toLowerCase().includes(query) ||
      node.author.toLowerCase().includes(query);
    const filteredChildren = filterTreeBySearch(node.children, query);

    if (matchesSelf || filteredChildren.length > 0) {
      result.push({
        ...node,
        isContextOnly: !matchesSelf,
        children: filteredChildren,
        moreStubs: [],
      });
    }
  }
  return result;
}

/**
 * Optionally hide stickied AutoModerator comments (top-level).
 */
export function filterAutoMod(nodes: CommentNode[], hideAutoMod: boolean): CommentNode[] {
  if (!hideAutoMod) return nodes;
  return nodes.filter(
    (n) => !(n.author.toLowerCase() === 'automoderator' && (n.isStickied || n.depth === 0))
  );
}

import type { MoreCommentsStub } from './types';

/**
 * Find the next pending MoreCommentsStub (prioritizing top-level stubs first, then nested).
 */
export function findNextMoreStub(
  nodes: CommentNode[],
  topLevelMoreStubs: MoreCommentsStub[]
): MoreCommentsStub | null {
  if (topLevelMoreStubs.length > 0) {
    return topLevelMoreStubs[0];
  }
  const queue: CommentNode[] = [...nodes];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node.moreStubs.length > 0) {
      return node.moreStubs[0];
    }
    for (const child of node.children) {
      queue.push(child);
    }
  }
  return null;
}

function mergeCommentLists(existing: CommentNode[], incoming: CommentNode[]): CommentNode[] {
  const incomingById = new Map<string, CommentNode>();
  for (const inc of incoming) {
    incomingById.set(inc.id, inc);
  }

  const seenIds = new Set<string>();
  const merged = existing.map((node) => {
    seenIds.add(node.id);
    const inc = incomingById.get(node.id);
    if (!inc) return node;
    // Merge deeper replies & stubs from the freshly fetched subtree into the existing node
    const mergedChildren = inc.children.length > 0 ? mergeCommentLists(node.children, inc.children) : node.children;
    const existingStubIds = new Set(node.moreStubs.map((s) => s.id));
    const mergedStubs = [
      ...node.moreStubs,
      ...inc.moreStubs.filter((s) => !existingStubIds.has(s.id)),
    ];
    return {
      ...node,
      children: mergedChildren,
      moreStubs: mergedStubs,
    };
  });

  for (const inc of incoming) {
    if (!seenIds.has(inc.id)) {
      seenIds.add(inc.id);
      merged.push(inc);
    }
  }

  return merged;
}

/**
 * Splice newly fetched comments (from a "more comments" stub) into the tree
 * under `parentId`, recursively merging nested replies so no child replies are lost.
 */
export function spliceMoreComments(
  nodes: CommentNode[],
  stubId: string,
  newComments: CommentNode[],
  parentId?: string,
  replacementStubs: MoreCommentsStub[] = []
): CommentNode[] {
  if (!parentId) {
    return mergeCommentLists(nodes, newComments);
  }

  const insertIntoParent = (list: CommentNode[]): CommentNode[] =>
    list.map((node) => {
      if (node.id === parentId) {
        const remaining = node.moreStubs.filter((s) => s.id !== stubId);
        const existingStubIds = new Set(remaining.map((s) => s.id));
        const extraStubs = replacementStubs.filter((s) => !existingStubIds.has(s.id));
        return {
          ...node,
          children: mergeCommentLists(node.children, newComments),
          moreStubs: [...remaining, ...extraStubs],
        };
      }
      if (node.children.length > 0) {
        return {
          ...node,
          children: insertIntoParent(node.children),
        };
      }
      return node;
    });

  return insertIntoParent(nodes);
}
