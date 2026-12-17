import { useState } from 'preact/hooks';
import { exportSettingsJson, importSettingsJson, normalizeSubredditName } from '../storage';
import type { DensityMode, ThemeMode, UserPreferences } from '../types';

export interface SubredditSidebarProps {
  isOpen: boolean;
  selectedFeed: string; // "__ALL__" or subreddit name
  prefs: UserPreferences;
  onSelectFeed: (feed: string) => void;
  onAddSubreddit: (sub: string) => void;
  onRemoveSubreddit: (sub: string) => void;
  onUpdatePrefs: (next: UserPreferences) => void;
  onCloseMobile: () => void;
  onViewOriginalReddit: () => void;
}

export function SubredditSidebar({
  isOpen,
  selectedFeed,
  prefs,
  onSelectFeed,
  onAddSubreddit,
  onRemoveSubreddit,
  onUpdatePrefs,
  onCloseMobile,
  onViewOriginalReddit,
}: SubredditSidebarProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const normalized = normalizeSubredditName(input);
    if (!normalized) {
      setError('Enter a valid subreddit name (letters, numbers, _).');
      return;
    }
    setError(null);
    onAddSubreddit(normalized);
    setInput('');
  };

  const openBackup = () => {
    setBackupText(exportSettingsJson(prefs));
    setBackupMsg(null);
    setShowBackupModal(true);
  };

  const handleImport = () => {
    const imported = importSettingsJson(backupText);
    if (!imported) {
      setBackupMsg('Invalid JSON format.');
      return;
    }
    onUpdatePrefs(imported);
    setBackupMsg('Imported successfully!');
    setTimeout(() => setShowBackupModal(false), 600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(backupText);
      setBackupMsg('Copied to clipboard!');
    } catch {
      setBackupMsg('Select all & copy from the box above.');
    }
  };

  return (
    <>
      {isOpen && <div class="rd-backdrop" onClick={onCloseMobile} />}
      <aside class={`rd-sidebar${isOpen ? ' open' : ''}`} aria-label="Followed Subreddits">
        <div class="rd-sidebar-header">
          <span class="rd-logo">reddittor</span>
          <div style="display: flex; gap: 6px; align-items: center;">
            <button type="button" class="rd-btn sm ghost" onClick={onViewOriginalReddit} title="Temporarily view standard Reddit">
              Original
            </button>
            <button type="button" class="rd-btn sm ghost" onClick={onCloseMobile} aria-label="Close sidebar">
              ×
            </button>
          </div>
        </div>

        <form class="rd-sub-form" onSubmit={handleSubmit}>
          <input
            type="text"
            class="rd-input"
            placeholder="Follow r/subreddit..."
            value={input}
            onInput={(e) => setInput((e.target as HTMLInputElement).value)}
            autocapitalize="none"
            autocorrect="off"
          />
          <button type="submit" class="rd-btn primary sm">
            +
          </button>
        </form>
        {error && (
          <div style="padding: 4px 12px; font-size: 12px; color: var(--nsfw);">{error}</div>
        )}

        <div class="rd-sub-list">
          <div
            class={`rd-sub-item${selectedFeed === '__HOME__' ? ' selected' : ''}`}
            onClick={() => {
              onSelectFeed('__HOME__');
              onCloseMobile();
            }}
          >
            <span class="rd-sub-name">🏠 My Home (Account)</span>
          </div>

          <div
            class={`rd-sub-item${selectedFeed === '__ALL__' ? ' selected' : ''}`}
            onClick={() => {
              onSelectFeed('__ALL__');
              onCloseMobile();
            }}
          >
            <span class="rd-sub-name">📚 All Followed ({prefs.followedSubreddits.length})</span>
          </div>

          {prefs.followedSubreddits.map((sub) => (
            <div
              key={sub}
              class={`rd-sub-item${selectedFeed.toLowerCase() === sub.toLowerCase() ? ' selected' : ''}`}
              onClick={() => {
                onSelectFeed(sub);
                onCloseMobile();
              }}
            >
              <span class="rd-sub-name">r/{sub}</span>
              <button
                type="button"
                class="rd-sub-remove"
                aria-label={`Unfollow r/${sub}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveSubreddit(sub);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div class="rd-sidebar-footer">
          <div class="rd-row">
            <span>Theme</span>
            <select
              class="rd-select"
              value={prefs.theme}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, theme: (e.target as HTMLSelectElement).value as ThemeMode })
              }
            >
              <option value="auto">Auto</option>
              <option value="dark">Dark</option>
              <option value="amoled">AMOLED</option>
              <option value="light">Light</option>
            </select>
          </div>
          <div class="rd-row">
            <span>Density</span>
            <select
              class="rd-select"
              value={prefs.density}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, density: (e.target as HTMLSelectElement).value as DensityMode })
              }
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </div>
          <label class="rd-row" style="cursor: pointer;">
            <span>Hide AutoModerator</span>
            <input
              type="checkbox"
              checked={prefs.hideAutoMod}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, hideAutoMod: (e.target as HTMLInputElement).checked })
              }
            />
          </label>
          <button type="button" class="rd-btn sm" onClick={openBackup}>
            Export / Import Subreddits
          </button>
        </div>
      </aside>

      {showBackupModal && (
        <div class="rd-modal-overlay" onClick={() => setShowBackupModal(false)}>
          <div class="rd-modal" onClick={(e) => e.stopPropagation()}>
            <div class="rd-row">
              <strong>Export / Import Settings</strong>
              <button type="button" class="rd-btn sm ghost" onClick={() => setShowBackupModal(false)}>
                ×
              </button>
            </div>
            <div style="font-size: 13px; color: var(--text-muted);">
              Copy this JSON to transfer your followed subreddits between iPhone and iPad, or paste a backup below and tap Import.
            </div>
            <textarea
              class="rd-textarea"
              value={backupText}
              onInput={(e) => setBackupText((e.target as HTMLTextAreaElement).value)}
            />
            {backupMsg && <div style="font-size: 13px; color: var(--op-text);">{backupMsg}</div>}
            <div class="rd-row">
              <button type="button" class="rd-btn sm" onClick={handleCopy}>
                Copy JSON
              </button>
              <button type="button" class="rd-btn sm primary" onClick={handleImport}>
                Import JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
