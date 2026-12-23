import { useState } from 'preact/hooks';
import { fetchSubscribedSubreddits } from '../fetcher';
import { formatBytes, type OfflineCacheStats } from '../offlineCache';
import type { OfflineDownloadProgress } from '../offlineDownloader';
import {
  exportSettingsJson,
  importSettingsJson,
  normalizeSubredditName,
  parseSubredditListInput,
} from '../storage';
import type { DensityMode, MotionMode, ThemeMode, UserPreferences } from '../types';

export interface SubredditSidebarProps {
  isOpen: boolean;
  selectedFeed: string; // "__HOME__", "__ALL__", "__SAVED__", "__OFFLINE__", or subreddit name
  savedCount: number;
  offlineStats: OfflineCacheStats;
  downloadProgress: OfflineDownloadProgress | null;
  canDownloadCurrentFeed: boolean;
  prefs: UserPreferences;
  onSelectFeed: (feed: string) => void;
  onAddSubreddit: (sub: string) => void;
  onRemoveSubreddit: (sub: string) => void;
  onUpdatePrefs: (next: UserPreferences) => void;
  onDownloadCurrentFeed: () => void;
  onCancelDownload: () => void;
  onClearOfflineCache: () => void;
  onCloseMobile: () => void;
  onViewOriginalReddit: () => void;
}

export function SubredditSidebar({
  isOpen,
  selectedFeed,
  savedCount,
  offlineStats,
  downloadProgress,
  canDownloadCurrentFeed,
  prefs,
  onSelectFeed,
  onAddSubreddit,
  onRemoveSubreddit,
  onUpdatePrefs,
  onDownloadCurrentFeed,
  onCancelDownload,
  onClearOfflineCache,
  onCloseMobile,
  onViewOriginalReddit,
}: SubredditSidebarProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [syncingSubs, setSyncingSubs] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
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

  const handleImportFromReddit = async () => {
    setSyncingSubs(true);
    setSyncStatus(null);
    try {
      const subs = await fetchSubscribedSubreddits();
      if (subs.length === 0) {
        setSyncStatus('No subscribed subreddits found (make sure you are logged into Reddit in Safari).');
        return;
      }
      const existingLower = new Set(prefs.followedSubreddits.map((s) => s.toLowerCase()));
      const merged = [
        ...prefs.followedSubreddits,
        ...subs.filter((s) => !existingLower.has(s.toLowerCase())),
      ];
      const addedCount = merged.length - prefs.followedSubreddits.length;
      onUpdatePrefs({ ...prefs, followedSubreddits: merged });
      setSyncStatus(
        addedCount > 0
          ? `Imported ${addedCount} new subreddit${addedCount === 1 ? '' : 's'} (${subs.length} total in account).`
          : `All ${subs.length} account subreddits are already in your list.`
      );
    } catch {
      setSyncStatus('Could not fetch Reddit subscriptions.');
    } finally {
      setSyncingSubs(false);
    }
  };

  const openBackup = () => {
    setBackupText(exportSettingsJson(prefs));
    setBackupMsg(null);
    setShowBackupModal(true);
  };

  const handleImport = (mode: 'merge' | 'replace') => {
    const fullJson = importSettingsJson(backupText);
    if (fullJson && mode === 'replace') {
      onUpdatePrefs(fullJson);
      setBackupMsg(`Replaced with ${fullJson.followedSubreddits.length} subreddits!`);
      setTimeout(() => setShowBackupModal(false), 600);
      return;
    }

    const parsedSubs = parseSubredditListInput(backupText);
    if (parsedSubs.length === 0) {
      setBackupMsg('No valid subreddit names found. Paste JSON, a list (one per line or comma-separated), or a reddit.com/r/sub1+sub2 URL.');
      return;
    }

    if (mode === 'replace') {
      onUpdatePrefs({ ...prefs, followedSubreddits: parsedSubs });
      setBackupMsg(`Replaced with ${parsedSubs.length} subreddits!`);
    } else {
      const existingLower = new Set(prefs.followedSubreddits.map((s) => s.toLowerCase()));
      const merged = [
        ...prefs.followedSubreddits,
        ...parsedSubs.filter((s) => !existingLower.has(s.toLowerCase())),
      ];
      onUpdatePrefs({ ...prefs, followedSubreddits: merged });
      setBackupMsg(`Added ${merged.length - prefs.followedSubreddits.length} new subreddits!`);
    }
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
          <div style="display: flex; align-items: baseline; gap: 6px;">
            <span class="rd-logo">reddittor</span>
            <a
              href={`https://ericbklok.github.io/reddittor/?t=${Date.now()}`}
              target="_blank"
              rel="noopener noreferrer"
              style="font-size: 11px; color: var(--op-text); text-decoration: none;"
              title="Open cache-busted update page"
            >
              v0.11.11 ↻
            </a>
          </div>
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

          <div
            class={`rd-sub-item${selectedFeed === '__SAVED__' ? ' selected' : ''}`}
            onClick={() => {
              onSelectFeed('__SAVED__');
              onCloseMobile();
            }}
          >
            <span class="rd-sub-name">⭐ Saved Posts ({savedCount})</span>
          </div>

          <div
            class={`rd-sub-item${selectedFeed === '__OFFLINE__' ? ' selected' : ''}`}
            onClick={() => {
              onSelectFeed('__OFFLINE__');
              onCloseMobile();
            }}
          >
            <span class="rd-sub-name">✈ Offline Library ({offlineStats.threadCount})</span>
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
          <div class="rd-offline-card">
            <label class="rd-row" style="cursor: pointer; font-weight: 600;">
              <span>✈ Offline Mode</span>
              <input
                type="checkbox"
                checked={prefs.offlineMode}
                onChange={(e) =>
                  onUpdatePrefs({ ...prefs, offlineMode: (e.target as HTMLInputElement).checked })
                }
              />
            </label>

            <div style="display: flex; gap: 6px;">
              {downloadProgress?.active ? (
                <button
                  type="button"
                  class="rd-btn sm"
                  style="flex: 1;"
                  onClick={onCancelDownload}
                >
                  ⏹ Stop ({Math.min(100, Math.round((downloadProgress.bytesUsed / Math.max(1, downloadProgress.maxBytes)) * 100))}%)
                </button>
              ) : (
                <button
                  type="button"
                  class="rd-btn sm primary"
                  style="flex: 1;"
                  disabled={!canDownloadCurrentFeed}
                  onClick={onDownloadCurrentFeed}
                  title="Download current feed and favorite subreddits to fill your offline cache limit"
                >
                  ⬇ Download Feed
                </button>
              )}
              <button
                type="button"
                class="rd-btn sm"
                disabled={offlineStats.totalBytes === 0 || Boolean(downloadProgress?.active)}
                onClick={onClearOfflineCache}
                title="Clear offline cache"
              >
                Clear
              </button>
            </div>

            {downloadProgress?.status && (
              <div style="font-size: 11.5px; color: var(--op-text); line-height: 1.3;">
                {downloadProgress.status}
              </div>
            )}

            <div style="display: flex; flex-direction: column; gap: 3px;">
              <div class="rd-row" style="font-size: 12px;">
                <span>Cache Limit</span>
                <span style="color: var(--text-muted); font-variant-numeric: tabular-nums;">
                  {formatBytes(downloadProgress?.active ? downloadProgress.bytesUsed : offlineStats.totalBytes)} / {prefs.offlineCacheMaxMB} MB
                </span>
              </div>
              <div class="rd-progress-track">
                <div
                  class="rd-progress-fill"
                  style={`width: ${Math.min(
                    100,
                    Math.round(
                      ((downloadProgress?.active ? downloadProgress.bytesUsed : offlineStats.totalBytes) /
                        Math.max(1, prefs.offlineCacheMaxMB * 1024 * 1024)) *
                        100
                    )
                  )}%;`}
                />
              </div>
              <input
                type="range"
                class="rd-slider"
                min={20}
                max={500}
                step={10}
                value={prefs.offlineCacheMaxMB}
                aria-label="Offline cache size limit in megabytes"
                onInput={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    offlineCacheMaxMB: Number((e.target as HTMLInputElement).value),
                  })
                }
              />
              <div style="font-size: 11px; color: var(--text-dim); line-height: 1.3;">
                {offlineStats.threadCount} threads · {offlineStats.mediaCount} images · Keep this tab open when going offline.
              </div>
            </div>
          </div>

          <button
            type="button"
            class="rd-btn sm"
            disabled={syncingSubs}
            onClick={() => void handleImportFromReddit()}
          >
            {syncingSubs ? 'Importing…' : '↓ Import My Reddit Subreddits'}
          </button>
          {syncStatus && (
            <div style="font-size: 12px; color: var(--op-text); line-height: 1.35;">{syncStatus}</div>
          )}

          <div class="rd-row">
            <span>Theme</span>
            <select
              class="rd-select"
              value={prefs.theme}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, theme: (e.target as HTMLSelectElement).value as ThemeMode })
              }
            >
              <option value="auto">Auto (System)</option>
              <option value="dark">Midnight Dark</option>
              <option value="light">Crisp Light</option>
              <option value="amoled">AMOLED Black</option>
              <option value="polished3d">✨ Polished 3D Tiles</option>
              <option value="cartoon">🎨 Cartoony Comic</option>
              <option value="synthwave">🌆 Neon Synthwave</option>
              <option value="paper">📖 Warm Paper</option>
              <option value="ocean3d">🌊 Frosted Ocean 3D</option>
            </select>
          </div>
          <div class="rd-row">
            <span>Animations</span>
            <select
              class="rd-select"
              value={prefs.motion}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, motion: (e.target as HTMLSelectElement).value as MotionMode })
              }
            >
              <option value="smooth">Smooth</option>
              <option value="bouncy">Playful / Bouncy</option>
              <option value="off">Off (Instant)</option>
            </select>
          </div>
          <div class="rd-row">
            <span>Card View</span>
            <select
              class="rd-select"
              value={prefs.density}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, density: (e.target as HTMLSelectElement).value as DensityMode })
              }
            >
              <option value="comfortable">Large Pictures</option>
              <option value="compact">Compact</option>
            </select>
          </div>
          {prefs.density !== 'compact' && (
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <div class="rd-row">
                <span>Picture Size</span>
                <span style="color: var(--text-muted); font-variant-numeric: tabular-nums;">
                  {prefs.imageMaxHeight}px
                </span>
              </div>
              <input
                type="range"
                class="rd-slider"
                min={180}
                max={760}
                step={20}
                value={prefs.imageMaxHeight}
                aria-label="Picture card size"
                onInput={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    imageMaxHeight: Number((e.target as HTMLInputElement).value),
                  })
                }
              />
            </div>
          )}
          <label class="rd-row" style="cursor: pointer;">
            <span>Auto-play Videos</span>
            <input
              type="checkbox"
              checked={prefs.autoPlayVideos}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, autoPlayVideos: (e.target as HTMLInputElement).checked })
              }
            />
          </label>
          <label class="rd-row" style="cursor: pointer;">
            <span>Video Timeline Bar</span>
            <input
              type="checkbox"
              checked={prefs.showVideoTimeline}
              onChange={(e) =>
                onUpdatePrefs({
                  ...prefs,
                  showVideoTimeline: (e.target as HTMLInputElement).checked,
                })
              }
            />
          </label>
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
            Export / Import List
          </button>
        </div>
      </aside>

      {showBackupModal && (
        <div class="rd-modal-overlay" onClick={() => setShowBackupModal(false)}>
          <div class="rd-modal" onClick={(e) => e.stopPropagation()}>
            <div class="rd-row">
              <strong>Export / Import Subreddits</strong>
              <button type="button" class="rd-btn sm ghost" onClick={() => setShowBackupModal(false)}>
                ×
              </button>
            </div>
            <div style="font-size: 13px; color: var(--text-muted);">
              Copy this JSON to transfer between iPhone &amp; iPad, or paste a list of subreddits (JSON, comma/newline-separated, or a <code>reddit.com/r/sub1+sub2</code> URL).
            </div>
            <textarea
              class="rd-textarea"
              value={backupText}
              onInput={(e) => setBackupText((e.target as HTMLTextAreaElement).value)}
            />
            {backupMsg && <div style="font-size: 13px; color: var(--op-text);">{backupMsg}</div>}
            <div class="rd-row">
              <button type="button" class="rd-btn sm" onClick={handleCopy}>
                Copy
              </button>
              <div style="display: flex; gap: 6px;">
                <button type="button" class="rd-btn sm" onClick={() => handleImport('merge')}>
                  Merge
                </button>
                <button type="button" class="rd-btn sm primary" onClick={() => handleImport('replace')}>
                  Replace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
