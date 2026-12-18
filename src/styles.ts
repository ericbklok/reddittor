export const APP_STYLES = `
:host {
  all: initial;
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-text-size-adjust: 100%;
  box-sizing: border-box;
}

*, *::before, *::after {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}

.rd-app {
  --bg: #0f1115;
  --bg-elevated: #171a21;
  --bg-card: #1c2029;
  --bg-hover: #252a36;
  --border: #2a303d;
  --text: #f0f2f6;
  --text-muted: #98a2b3;
  --text-dim: #667085;
  --accent: #ff5722;
  --accent-soft: rgba(255, 87, 34, 0.16);
  --op-bg: rgba(59, 130, 246, 0.18);
  --op-text: #60a5fa;
  --op-border: #3b82f6;
  --sticky: #22c55e;
  --nsfw: #ef4444;
  --depth-0: #3b82f6;
  --depth-1: #22c55e;
  --depth-2: #eab308;
  --depth-3: #f97316;
  --depth-4: #a855f7;
  --depth-5: #ec4899;

  position: relative;
  width: 100%;
  min-height: 100dvh;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  font-size: 15px;
  line-height: 1.45;
}

.rd-app[data-theme="light"] {
  --bg: #f4f5f7;
  --bg-elevated: #ffffff;
  --bg-card: #ffffff;
  --bg-hover: #eef0f4;
  --border: #e2e6ee;
  --text: #111827;
  --text-muted: #4b5563;
  --text-dim: #9ca3af;
  --accent: #ea580c;
  --accent-soft: rgba(234, 88, 12, 0.12);
  --op-bg: rgba(37, 99, 235, 0.12);
  --op-text: #1d4ed8;
  --op-border: #2563eb;
}

.rd-app[data-theme="amoled"] {
  --bg: #000000;
  --bg-elevated: #0a0a0c;
  --bg-card: #101216;
  --bg-hover: #1a1d24;
  --border: #1f232c;
}

/* Collapsible subreddit drawer on both iPhone and iPad */
.rd-sidebar {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  width: min(300px, 84vw);
  z-index: 40;
  background: var(--bg-elevated);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  overflow: hidden;
  display: none;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.55);
}

.rd-sidebar.open {
  display: flex;
}

.rd-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 35;
}

.rd-main {
  flex: 1;
  display: flex;
  min-width: 0;
  position: relative;
}

/* Single-column feed uses natural window scrolling so Safari 26 draws behind Dynamic Island */
.rd-feed-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  min-width: 0;
}

/* Inline at top of feed (no sticky/fixed bar at top:0) so iOS 26 Safari lets content scroll behind Dynamic Island */
.rd-feed-sticky-top {
  position: relative;
  z-index: 20;
  background: var(--bg-elevated);
}

/* When scrolling back up mid-feed, float the toolbar 12px below the top edge so Safari 26 doesn't lock a solid status bar */
.rd-feed-sticky-top.floating {
  position: fixed;
  top: 12px;
  left: 10px;
  right: 10px;
  max-width: 800px;
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
}

.rd-feed-sticky-top.floating .rd-header {
  padding-top: 8px;
  padding-bottom: 8px;
  min-height: 44px;
}

.rd-thread-header-wrap {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
  flex-shrink: 0;
  z-index: 15;
}

.rd-thread-header-inner {
  overflow: hidden;
  min-height: 0;
}

.rd-thread-header-wrap.hidden {
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
}

.rd-main:not(.has-thread) .rd-feed-inner {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
}

.rd-main:not(.has-thread) .rd-feed-pane .rd-scroll {
  overflow: visible;
}

.rd-thread-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  min-width: 0;
  position: relative;
}

.rd-main:not(.has-thread) .rd-thread-pane {
  display: none;
}

.rd-split-resizer {
  display: none;
}

/* iPad / wide viewport (>= 840px) when a thread IS open: independent 2-column split */
@media (min-width: 840px) {
  .rd-app.has-thread {
    position: fixed;
    inset: 0;
    height: 100dvh;
    overflow: hidden;
  }
  .rd-app.has-thread .rd-main {
    height: 100%;
    overflow: hidden;
  }
  .rd-app.has-thread .rd-feed-pane {
    flex: 0 0 var(--feed-pane-width, 46%);
    min-width: 280px;
    max-width: 72%;
    border-right: 1px solid var(--border);
    height: 100%;
    overflow: hidden;
  }
  .rd-app.has-thread .rd-split-resizer {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 14px;
    width: 14px;
    margin: 0 -7px;
    z-index: 25;
    cursor: col-resize;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    position: relative;
  }
  .rd-app.has-thread .rd-split-resizer::after {
    content: '';
    width: 4px;
    height: 44px;
    border-radius: 999px;
    background: var(--border);
    transition: background 0.14s ease, height 0.14s ease, width 0.14s ease;
  }
  .rd-app.has-thread .rd-split-resizer:hover::after,
  .rd-app.has-thread .rd-split-resizer.dragging::after {
    background: var(--accent);
    width: 5px;
    height: 64px;
  }
  .rd-app.has-thread .rd-feed-sticky-top {
    position: sticky;
    top: 0;
    transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .rd-app.has-thread .rd-feed-sticky-top.hidden {
    transform: translateY(-100%);
    pointer-events: none;
  }
  .rd-app.has-thread .rd-thread-pane {
    height: 100%;
    overflow: hidden;
  }
}

/* Mobile / narrow viewport (< 840px): feed stays on window scroll, thread slides over */
@media (max-width: 839px) {
  .rd-feed-pane .rd-scroll {
    overflow: visible;
  }
  .rd-main:not(.has-thread) .rd-thread-pane,
  .rd-thread-pane {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 30;
    overflow: hidden;
    overscroll-behavior: contain;
    box-shadow: -8px 0 32px rgba(0, 0, 0, 0.45);
  }
  .rd-thread-pane.open {
    display: flex;
  }
}

/* Headers & toolbars */
.rd-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: calc(10px + env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px)) 10px max(12px, env(safe-area-inset-left, 0px));
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  min-height: 52px;
}

.rd-header-title {
  font-size: 16px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.rd-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text);
  border-radius: 10px;
  padding: 0 12px;
  min-height: 36px;
  min-width: 36px;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  flex-shrink: 0;
}
.rd-btn:active {
  opacity: 0.72;
}
.rd-btn.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.rd-btn.active {
  background: var(--op-bg);
  border-color: var(--op-border);
  color: var(--op-text);
}
.rd-btn.ghost {
  background: transparent;
  border-color: transparent;
}
.rd-btn.sm {
  min-height: 30px;
  padding: 0 10px;
  font-size: 13px;
  border-radius: 8px;
}

/* Sidebar */
.rd-sidebar-header {
  padding: 14px 14px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
}
.rd-logo {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--accent);
}
.rd-sub-form {
  display: flex;
  gap: 6px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}
.rd-input {
  flex: 1;
  min-width: 0;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 8px 10px;
  color: var(--text);
  font-size: 14px;
  outline: none;
}
.rd-input:focus {
  border-color: var(--accent);
}
.rd-sub-list {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 8px;
}
.rd-sub-item {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 10px;
  padding: 2px 4px 2px 10px;
  margin-bottom: 2px;
  cursor: pointer;
  min-height: 40px;
}
.rd-sub-item:hover {
  background: var(--bg-hover);
}
.rd-sub-item.selected {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 700;
}
.rd-sub-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rd-sub-remove {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text-dim);
  width: 32px;
  height: 32px;
  border-radius: 8px;
  font-size: 16px;
  cursor: pointer;
}
.rd-sub-remove:hover {
  color: var(--nsfw);
  background: rgba(239, 68, 68, 0.12);
}
.rd-sidebar-footer {
  border-top: 1px solid var(--border);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  max-height: 58%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.rd-offline-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rd-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--bg);
  overflow: hidden;
}
.rd-progress-fill {
  height: 100%;
  background: var(--accent);
  border-radius: 999px;
  transition: width 0.18s ease;
}
.rd-offline-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 12px;
  background: var(--op-bg);
  border-bottom: 1px solid var(--op-border);
  color: var(--op-text);
  font-size: 12.5px;
  font-weight: 600;
}
.rd-download-banner {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 7px 12px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--text-muted);
}
.rd-cached-dot {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11.5px;
  color: var(--sticky);
  font-weight: 600;
}
.rd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.rd-select {
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 5px 8px;
  font-size: 13px;
}

/* Sort bar */
.rd-sort-bar {
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
  flex-shrink: 0;
}
.rd-sort-bar::-webkit-scrollbar {
  display: none;
}
.rd-pill {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.rd-pill.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}

/* Feed scroll list */
.rd-scroll {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  padding-bottom: calc(28px + env(safe-area-inset-bottom, 0px));
}

.rd-post-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  cursor: pointer;
  transition: background 0.12s ease;
}
.rd-post-card:hover {
  background: var(--bg-hover);
}
.rd-post-card.selected {
  background: var(--bg-card);
  box-shadow: inset 3px 0 0 var(--accent);
}
.rd-post-card.read .rd-post-title {
  color: var(--text-muted);
}
.rd-post-card.compact {
  flex-direction: row;
  gap: 10px;
  padding: 10px 14px;
}
.rd-post-main {
  flex: 1;
  min-width: 0;
}
.rd-post-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.rd-sub-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px 2px 3px;
  border-radius: 999px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text);
  font-weight: 700;
  font-size: 12.5px;
  line-height: 1.2;
}
.rd-sub-icon {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-hover);
}
.rd-sub-icon-fallback {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-transform: uppercase;
}
.rd-sub-tag {
  font-weight: 700;
  color: var(--text);
}
.rd-post-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
  margin: 0 0 6px;
  line-height: 1.35;
  word-break: break-word;
}
.rd-post-excerpt {
  font-size: 14px;
  line-height: 1.48;
  color: var(--text-muted);
  margin: 0 0 8px;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.rd-post-card.compact .rd-post-title {
  font-size: 15px;
}
.rd-card-media {
  position: relative;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: #08090c;
  border: 1px solid var(--border);
  margin: 2px 0 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: pan-y;
}
.rd-card-img {
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: var(--card-img-max-h, 420px);
  object-fit: contain;
  display: block;
  background: #000;
}
.rd-video-shell {
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: #000;
  border: 1px solid var(--border);
  margin: 2px 0 4px;
  display: flex;
  flex-direction: column;
}
.rd-video-shell.in-thread {
  border-radius: 10px;
  margin: 10px 0;
}
.rd-video-stage {
  position: relative;
  width: 100%;
  max-height: var(--card-img-max-h, 420px);
  background: #000;
  overflow: hidden;
  touch-action: pan-y;
}
.rd-video-shell.in-thread .rd-video-stage {
  max-height: 70vh;
}
.rd-card-video,
.rd-thread-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  background: #000;
}
.rd-video-timeline {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.rd-timeline-play {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 13px;
  line-height: 1;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}
.rd-timeline-play:active {
  background: var(--bg-hover);
}
.rd-timeline-range {
  flex: 1;
  min-width: 0;
  height: 18px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}
.rd-timeline-time {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--text-muted);
}
.rd-slider {
  width: 100%;
  accent-color: var(--accent);
  cursor: pointer;
}
.rd-media-pill {
  position: absolute;
  right: 10px;
  bottom: 10px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 999px;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.rd-media-expand-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(0, 0, 0, 0.62);
  color: #fff;
  font-size: 16px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  z-index: 3;
}
.rd-media-expand-btn:active {
  transform: scale(0.92);
}
.rd-post-stats {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--text-muted);
}
.rd-thumb {
  width: 68px;
  height: 68px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-card);
  border: 1px solid var(--border);
}
.rd-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: var(--bg-card);
  color: var(--text-muted);
  border: 1px solid var(--border);
}
.rd-badge.op {
  background: var(--op-bg);
  color: var(--op-text);
  border-color: var(--op-border);
}
.rd-badge.sticky {
  color: var(--sticky);
  border-color: rgba(34, 197, 94, 0.4);
}
.rd-badge.nsfw {
  color: var(--nsfw);
  border-color: rgba(239, 68, 68, 0.4);
}

/* Thread view */
.rd-thread-post {
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
}
.rd-thread-title {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.3;
  margin: 6px 0 10px;
}
.rd-thread-body {
  font-size: 15px;
  line-height: 1.55;
  color: var(--text);
  word-break: break-word;
}
.rd-thread-body p, .rd-comment-body p {
  margin: 0 0 8px;
}
.rd-thread-body p:last-child, .rd-comment-body p:last-child {
  margin-bottom: 0;
}
.rd-thread-body a, .rd-comment-body a {
  color: var(--op-text);
  text-decoration: underline;
  word-break: break-word;
}
.rd-thread-body blockquote, .rd-comment-body blockquote {
  margin: 6px 0;
  padding: 4px 10px;
  border-left: 3px solid var(--border);
  color: var(--text-muted);
  background: rgba(128, 128, 128, 0.06);
  border-radius: 0 6px 6px 0;
}
.rd-thread-body pre, .rd-comment-body pre {
  overflow-x: auto;
  padding: 8px 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 13px;
}
.rd-thread-body code, .rd-comment-body code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  background: rgba(128, 128, 128, 0.14);
  padding: 1px 4px;
  border-radius: 4px;
}
.rd-thread-body pre code, .rd-comment-body pre code {
  background: transparent;
  padding: 0;
}
.rd-media-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0;
}
.rd-media-img {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  border-radius: 10px;
  background: #000;
  border: 1px solid var(--border);
}
.rd-link-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  margin: 10px 0;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--op-text);
  text-decoration: none;
  font-size: 14px;
  font-weight: 600;
}

/* Comment toolbar */
.rd-comment-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 5;
}

/* Comment tree */
.rd-comments-list {
  padding: 6px 10px 96px;
}
.rd-comment {
  position: relative;
  margin-top: 6px;
  padding-left: 10px;
  border-left: 2.5px solid var(--depth-0);
}
.rd-comment[data-depth="0"] {
  padding-left: 0;
  border-left: none;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.rd-comment[data-depth="0"]:first-child {
  border-top: none;
  margin-top: 4px;
  padding-top: 4px;
}
.rd-comment[data-depth-mod="1"] { border-left-color: var(--depth-0); }
.rd-comment[data-depth-mod="2"] { border-left-color: var(--depth-1); }
.rd-comment[data-depth-mod="3"] { border-left-color: var(--depth-2); }
.rd-comment[data-depth-mod="4"] { border-left-color: var(--depth-3); }
.rd-comment[data-depth-mod="5"] { border-left-color: var(--depth-4); }
.rd-comment[data-depth-mod="0"]:not([data-depth="0"]) { border-left-color: var(--depth-5); }

.rd-comment-card {
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
}
.rd-comment-card:active {
  background: var(--bg-hover);
}
.rd-comment-card.is-op {
  background: var(--op-bg);
}
.rd-comment-card.is-context {
  opacity: 0.72;
}
.rd-comment-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.rd-comment-author {
  font-weight: 700;
  color: var(--text);
}
.rd-comment-card.is-op .rd-comment-author {
  color: var(--op-text);
}
.rd-comment-body {
  font-size: 14.5px;
  line-height: 1.5;
  color: var(--text);
  word-break: break-word;
}
.rd-collapsed-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

/* Floating comment jump controls (Apollo-style) */
.rd-jump-controls {
  position: absolute;
  right: 14px;
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 15;
}
.rd-jump-btn {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 18px;
  font-weight: 700;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rd-jump-btn:active {
  transform: scale(0.94);
}

/* Empty / loading / error states */
.rd-state {
  padding: 36px 20px;
  text-align: center;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.rd-load-more {
  padding: 16px;
  display: flex;
  justify-content: center;
}

/* Modal */
.rd-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.rd-modal {
  width: min(460px, 100%);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rd-textarea {
  width: 100%;
  min-height: 150px;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

/* Floating button when user temporarily switches to original Reddit */
.rd-restore-fab {
  position: fixed;
  right: 16px;
  bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  z-index: 2147483647;
  pointer-events: auto;
  background: #ff5722;
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.28);
  border-radius: 999px;
  padding: 12px 18px;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
  font-size: 15px;
  font-weight: 700;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.48);
  cursor: pointer;
}
.rd-restore-fab:active {
  transform: scale(0.96);
}

/* Full-screen Gallery Lightbox */
.rd-lightbox {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgba(0, 0, 0, 0.94);
  display: flex;
  flex-direction: column;
  pointer-events: auto;
}
.rd-lightbox-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: calc(12px + env(safe-area-inset-top, 0px)) 16px 12px;
  background: rgba(15, 17, 21, 0.82);
  color: #fff;
  flex-shrink: 0;
}
.rd-lightbox-title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rd-lightbox-stage {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 12px calc(16px + env(safe-area-inset-bottom, 0px));
  overflow: hidden;
}
.rd-lightbox-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 6px;
}
.rd-lightbox-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rd-lightbox-nav.prev { left: 12px; }
.rd-lightbox-nav.next { right: 12px; }

/* Jump Bar modal */
.rd-jump-modal {
  max-height: 75vh;
}
.rd-jump-list {
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  max-height: 55vh;
}
.rd-jump-section {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-dim);
  padding: 8px 10px 4px;
}
.rd-header-title-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 16px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  text-align: left;
  cursor: pointer;
  padding: 4px 2px;
}
.rd-sub-pill:hover {
  border-color: var(--accent);
}
.rd-sub-pill:active {
  opacity: 0.72;
}

/* Inline swipeable multi-photo carousel */
.rd-carousel {
  position: relative;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: #08090c;
  border: 1px solid var(--border);
  margin: 2px 0 4px;
}
.rd-carousel.in-thread {
  margin: 10px 0;
  border-radius: 10px;
}
.rd-carousel-track {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  touch-action: pan-x pan-y;
  scrollbar-width: none;
}
.rd-carousel-track::-webkit-scrollbar {
  display: none;
}
.rd-carousel-slide {
  flex: 0 0 100%;
  width: 100%;
  height: var(--card-img-max-h, 420px);
  scroll-snap-align: start;
  scroll-snap-stop: always;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #08090c;
  overflow: hidden;
}
.rd-carousel.in-thread .rd-carousel-slide {
  height: min(65vh, 640px);
}
.rd-carousel-img {
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
  cursor: zoom-in;
}
.rd-carousel-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(0, 0, 0, 0.58);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rd-carousel-nav.prev { left: 8px; }
.rd-carousel-nav.next { right: 8px; }
.rd-carousel-dots {
  position: absolute;
  left: 50%;
  bottom: 10px;
  transform: translateX(-50%);
  display: flex;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.52);
  pointer-events: none;
}
.rd-carousel-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.4);
}
.rd-carousel-dot.active {
  background: #fff;
}
`;
