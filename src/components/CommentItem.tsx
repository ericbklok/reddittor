import { countDescendants } from '../commentTree';
import type { CommentNode, MoreCommentsStub } from '../types';
import { formatRelativeTime, formatScore } from '../utils/format';

export interface CommentItemProps {
  node: CommentNode;
  collapsedIds: Set<string>;
  loadingStubIds: Set<string>;
  onToggleCollapse: (commentId: string) => void;
  onLoadMoreStub: (stub: MoreCommentsStub) => void;
}

export function CommentItem({
  node,
  collapsedIds,
  loadingStubIds,
  onToggleCollapse,
  onLoadMoreStub,
}: CommentItemProps) {
  const isCollapsed = collapsedIds.has(node.id);
  const descendantCount = countDescendants(node);
  const depthMod = node.depth % 6;

  const handleCardClick = (e: MouseEvent) => {
    // Allow clicking links, buttons, or inline images inside comments without collapsing the thread
    const target = e.target as HTMLElement | null;
    if (target && target.closest('a, button, img')) return;
    onToggleCollapse(node.id);
  };

  return (
    <div
      class="rd-comment"
      data-comment-id={node.id}
      data-depth={node.depth}
      data-depth-mod={depthMod}
    >
      <div
        class={`rd-comment-card${node.isOP ? ' is-op' : ''}${node.isContextOnly ? ' is-context' : ''}`}
        onClick={handleCardClick}
      >
        <div class="rd-comment-header">
          <span class="rd-comment-author">u/{node.author}</span>
          {node.isOP && <span class="rd-badge op">OP</span>}
          {node.isStickied && <span class="rd-badge sticky">Mod</span>}
          {node.isContextOnly && <span class="rd-badge">Context</span>}
          <span>▲ {formatScore(node.score)}</span>
          {node.createdTimestamp && <span>· {formatRelativeTime(node.createdTimestamp)}</span>}
          {isCollapsed && (
            <span class="rd-collapsed-pill">
              +{descendantCount + 1} {descendantCount === 0 ? 'hidden' : 'replies'}
            </span>
          )}
        </div>

        {!isCollapsed && (
          <div
            class="rd-comment-body"
            dangerouslySetInnerHTML={{ __html: node.bodyHtml || '<p><em>[no content]</em></p>' }}
          />
        )}
      </div>

      {!isCollapsed && (
        <>
          {node.children.map((child) => (
            <CommentItem
              key={child.id}
              node={child}
              collapsedIds={collapsedIds}
              loadingStubIds={loadingStubIds}
              onToggleCollapse={onToggleCollapse}
              onLoadMoreStub={onLoadMoreStub}
            />
          ))}

          {node.moreStubs.map((stub) => (
            <div key={stub.id} style="margin: 6px 0 6px 10px;">
              <button
                type="button"
                class="rd-btn sm"
                disabled={loadingStubIds.has(stub.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  onLoadMoreStub(stub);
                }}
              >
                {loadingStubIds.has(stub.id) ? 'Loading…' : stub.label}
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
