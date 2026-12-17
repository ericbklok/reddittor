import { useMemo, useState } from 'preact/hooks';
import { normalizeSubredditName } from '../storage';

export interface JumpBarModalProps {
  followedSubreddits: string[];
  recentSubreddits: string[];
  savedCount: number;
  onJump: (feed: string) => void;
  onClose: () => void;
}

export function JumpBarModal({
  followedSubreddits,
  recentSubreddits,
  savedCount,
  onJump,
  onClose,
}: JumpBarModalProps) {
  const [query, setQuery] = useState('');

  const cleanedQuery = query.trim().replace(/^\/?r\//i, '');
  const validDirectSub = normalizeSubredditName(cleanedQuery);

  const filteredFollowed = useMemo(() => {
    const q = cleanedQuery.toLowerCase();
    if (!q) return followedSubreddits.slice(0, 12);
    return followedSubreddits.filter((s) => s.toLowerCase().includes(q)).slice(0, 12);
  }, [followedSubreddits, cleanedQuery]);

  const filteredRecent = useMemo(() => {
    const q = cleanedQuery.toLowerCase();
    return recentSubreddits
      .filter((s) => (!q || s.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [recentSubreddits, cleanedQuery]);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (validDirectSub) {
      onJump(validDirectSub);
      onClose();
    } else if (filteredFollowed[0]) {
      onJump(filteredFollowed[0]);
      onClose();
    }
  };

  return (
    <div class="rd-modal-overlay" onClick={onClose}>
      <div class="rd-modal rd-jump-modal" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleSubmit} style="display: flex; gap: 8px;">
          <input
            type="text"
            class="rd-input"
            placeholder="Jump to r/subreddit (e.g. nba)…"
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            autocapitalize="none"
            autocorrect="off"
            autoFocus
          />
          <button type="submit" class="rd-btn primary sm" disabled={!validDirectSub && filteredFollowed.length === 0}>
            Go
          </button>
          <button type="button" class="rd-btn sm ghost" onClick={onClose} aria-label="Close">
            ×
          </button>
        </form>

        <div class="rd-jump-list">
          {validDirectSub && (
            <div
              class="rd-sub-item selected"
              onClick={() => {
                onJump(validDirectSub);
                onClose();
              }}
            >
              <span class="rd-sub-name">→ Jump to r/{validDirectSub}</span>
            </div>
          )}

          {!cleanedQuery && (
            <>
              <div
                class="rd-sub-item"
                onClick={() => {
                  onJump('__HOME__');
                  onClose();
                }}
              >
                <span class="rd-sub-name">🏠 My Home (Account)</span>
              </div>
              <div
                class="rd-sub-item"
                onClick={() => {
                  onJump('__ALL__');
                  onClose();
                }}
              >
                <span class="rd-sub-name">📚 All Followed ({followedSubreddits.length})</span>
              </div>
              <div
                class="rd-sub-item"
                onClick={() => {
                  onJump('__SAVED__');
                  onClose();
                }}
              >
                <span class="rd-sub-name">⭐ Saved Posts ({savedCount})</span>
              </div>
            </>
          )}

          {filteredRecent.length > 0 && (
            <>
              <div class="rd-jump-section">Recent</div>
              {filteredRecent.map((sub) => (
                <div
                  key={`recent-${sub}`}
                  class="rd-sub-item"
                  onClick={() => {
                    onJump(sub);
                    onClose();
                  }}
                >
                  <span class="rd-sub-name">🕒 r/{sub}</span>
                </div>
              ))}
            </>
          )}

          {filteredFollowed.length > 0 && (
            <>
              <div class="rd-jump-section">Followed</div>
              {filteredFollowed.map((sub) => (
                <div
                  key={`sub-${sub}`}
                  class="rd-sub-item"
                  onClick={() => {
                    onJump(sub);
                    onClose();
                  }}
                >
                  <span class="rd-sub-name">r/{sub}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
