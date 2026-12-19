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

/* Polished 3D Tiles theme: elevated glossy beveled cards with clear visual separation */
.rd-app[data-theme="polished3d"] {
  --bg: #0a0d14;
  --bg-elevated: #141925;
  --bg-card: #1c2231;
  --bg-hover: #252d40;
  --border: rgba(255, 255, 255, 0.11);
  --text: #f3f6fc;
  --text-muted: #9aa7bd;
  --text-dim: #66758f;
  --accent: #ff6b3d;
  --accent-soft: rgba(255, 107, 61, 0.18);
}
.rd-app[data-theme="polished3d"] .rd-post-card {
  margin: 12px 10px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: linear-gradient(180deg, #242b3c 0%, #171c28 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.15),
    inset 0 -1px 0 rgba(0, 0, 0, 0.45),
    0 10px 24px rgba(0, 0, 0, 0.5),
    0 2px 6px rgba(0, 0, 0, 0.35);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.rd-app[data-theme="polished3d"] .rd-post-card:active {
  transform: translateY(1px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    0 4px 12px rgba(0, 0, 0, 0.45);
}
.rd-app[data-theme="polished3d"] .rd-post-card.selected {
  border-color: var(--accent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 0 0 1px var(--accent),
    0 12px 28px rgba(0, 0, 0, 0.55);
}
.rd-app[data-theme="polished3d"] .rd-comment-card {
  border-radius: 12px;
  background: linear-gradient(180deg, #202636 0%, #161b27 100%);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 4px 12px rgba(0, 0, 0, 0.32);
  margin-bottom: 6px;
}
.rd-app[data-theme="polished3d"] .rd-btn {
  background: linear-gradient(180deg, #2a3246 0%, #1d2332 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 2px 6px rgba(0, 0, 0, 0.35);
}
.rd-app[data-theme="polished3d"] .rd-btn.primary {
  background: linear-gradient(180deg, #ff7a4d 0%, #e64d1f 100%);
}
.rd-app[data-theme="polished3d"] .rd-btn.ghost {
  background: transparent;
  box-shadow: none;
}

/* Cartoony / Comic Book theme: bold ink outlines & pop-art shadows */
.rd-app[data-theme="cartoon"] {
  --bg: #fff5d6;
  --bg-elevated: #ffe699;
  --bg-card: #ffffff;
  --bg-hover: #fff1c2;
  --border: #18181b;
  --text: #18181b;
  --text-muted: #3f3f46;
  --text-dim: #71717a;
  --accent: #ff4757;
  --accent-soft: #ffe0e3;
  --op-bg: #dbeafe;
  --op-text: #1d4ed8;
  --op-border: #18181b;
  font-family: ui-rounded, "SF Pro Rounded", "Marker Felt", -apple-system, BlinkMacSystemFont, sans-serif;
}
.rd-app[data-theme="cartoon"] .rd-header {
  border-bottom: 2.5px solid #18181b;
}
.rd-app[data-theme="cartoon"] .rd-sort-bar {
  border-bottom: 2.5px solid #18181b;
  background: #fffbeb;
}
.rd-app[data-theme="cartoon"] .rd-post-card {
  margin: 14px 10px;
  border-radius: 18px;
  border: 2.5px solid #18181b;
  background: #ffffff;
  box-shadow: 4px 4px 0 #18181b;
  transition: transform 0.1s ease, box-shadow 0.1s ease;
}
.rd-app[data-theme="cartoon"] .rd-post-card:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 #18181b;
}
.rd-app[data-theme="cartoon"] .rd-post-card.selected {
  background: #fff9db;
  box-shadow: 4px 4px 0 #ff4757;
  border-color: #18181b;
}
.rd-app[data-theme="cartoon"] .rd-post-title {
  font-weight: 800;
}
.rd-app[data-theme="cartoon"] .rd-btn,
.rd-app[data-theme="cartoon"] .rd-pill,
.rd-app[data-theme="cartoon"] .rd-sub-pill {
  border: 2px solid #18181b;
  box-shadow: 2px 2px 0 #18181b;
}
.rd-app[data-theme="cartoon"] .rd-btn.ghost {
  border-color: transparent;
  box-shadow: none;
}
.rd-app[data-theme="cartoon"] .rd-comment-card {
  border: 2px solid #18181b;
  border-radius: 14px;
  background: #fffef9;
  box-shadow: 3px 3px 0 #18181b;
  margin-bottom: 8px;
}

/* Neon Synthwave theme: retro-futuristic violet & glowing magenta/cyan */
.rd-app[data-theme="synthwave"] {
  --bg: #0d071c;
  --bg-elevated: #170d2e;
  --bg-card: #1d113a;
  --bg-hover: #28184f;
  --border: rgba(255, 46, 151, 0.34);
  --text: #f7ebff;
  --text-muted: #c2a9e3;
  --text-dim: #8468ad;
  --accent: #ff2e97;
  --accent-soft: rgba(255, 46, 151, 0.2);
  --op-bg: rgba(0, 229, 255, 0.16);
  --op-text: #00e5ff;
  --op-border: #00e5ff;
}
.rd-app[data-theme="synthwave"] .rd-post-card {
  margin: 12px 10px;
  border-radius: 14px;
  border: 1px solid rgba(255, 46, 151, 0.32);
  background: linear-gradient(180deg, #1f123d 0%, #140b2b 100%);
  box-shadow: 0 6px 20px rgba(139, 92, 246, 0.22), inset 0 1px 0 rgba(0, 229, 255, 0.2);
}
.rd-app[data-theme="synthwave"] .rd-comment-card {
  border-radius: 12px;
  background: #170d2e;
  border: 1px solid rgba(0, 229, 255, 0.2);
  margin-bottom: 6px;
}

/* Warm Paper / Editorial theme: sepia book-paper comfort with serif headlines */
.rd-app[data-theme="paper"] {
  --bg: #efe7d6;
  --bg-elevated: #f8f2e4;
  --bg-card: #fbf8f0;
  --bg-hover: #f0e6d2;
  --border: #d9ccb4;
  --text: #2a2118;
  --text-muted: #5c4e3e;
  --text-dim: #8c7b66;
  --accent: #c25934;
  --accent-soft: rgba(194, 89, 52, 0.14);
  --op-bg: rgba(45, 106, 79, 0.13);
  --op-text: #2d6a4f;
  --op-border: #2d6a4f;
}
.rd-app[data-theme="paper"] .rd-post-card {
  margin: 10px 10px;
  border-radius: 10px;
  border: 1px solid #d9ccb4;
  background: #fbf8f0;
  box-shadow: 0 2px 8px rgba(60, 42, 20, 0.08);
}
.rd-app[data-theme="paper"] .rd-post-title,
.rd-app[data-theme="paper"] .rd-thread-title {
  font-family: "New York", Georgia, "Times New Roman", serif;
  letter-spacing: -0.01em;
}

/* Frosted Ocean 3D theme: deep sea canvas with luminous aqua-rimmed 3D tiles */
.rd-app[data-theme="ocean3d"] {
  --bg: #061523;
  --bg-elevated: #0b2033;
  --bg-card: #102a42;
  --bg-hover: #163754;
  --border: rgba(56, 189, 248, 0.22);
  --text: #ebf7ff;
  --text-muted: #93bed9;
  --text-dim: #5d88a6;
  --accent: #38bdf8;
  --accent-soft: rgba(56, 189, 248, 0.18);
  --op-bg: rgba(45, 212, 191, 0.18);
  --op-text: #2dd4bf;
  --op-border: #2dd4bf;
}
.rd-app[data-theme="ocean3d"] .rd-post-card {
  margin: 12px 10px;
  border-radius: 18px;
  border: 1px solid rgba(56, 189, 248, 0.24);
  background: linear-gradient(180deg, #13314a 0%, #0b1f31 100%);
  box-shadow:
    inset 0 1px 0 rgba(125, 211, 252, 0.22),
    0 10px 24px rgba(2, 10, 20, 0.55);
}
.rd-app[data-theme="ocean3d"] .rd-comment-card {
  border-radius: 12px;
  background: linear-gradient(180deg, #112c43 0%, #0b1e30 100%);
  border: 1px solid rgba(56, 189, 248, 0.15);
  margin-bottom: 6px;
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
  min-height: 0;
  position: relative;
}

/* Single-column feed uses natural window scrolling so Safari 26 draws behind Dynamic Island */
.rd-feed-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  min-width: 0;
  min-height: 0;
}

/* Inline at top of feed (no fixed/sticky bar at top:0) so iOS 26 Safari always draws behind Dynamic Island */
.rd-feed-sticky-top {
  position: relative;
  z-index: 20;
  background: var(--bg-elevated);
}

/* Compact bottom-left quick nav pill (< 120px wide, away from top edge so Dynamic Island never locks) */
.rd-quick-pill {
  position: fixed;
  left: 14px;
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  z-index: 24;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  border-radius: 999px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
}

.rd-thread-header-wrap {
  flex-shrink: 0;
  z-index: 15;
}

.rd-thread-header-inner {
  min-height: 0;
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
  min-height: 0;
  position: relative;
}

.rd-main:not(.has-thread) .rd-thread-pane {
  display: none;
}

.rd-split-resizer {
  display: none;
}

/* Shared split-pane shell when a thread IS open (both landscape left/right and portrait top/bottom) */
.rd-app.has-thread {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.rd-app.has-thread .rd-main {
  height: 100%;
  overflow: hidden;
}
.rd-app.has-thread .rd-thread-pane {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* Landscape phone / iPad / wide viewport (>= 680px): Left/Right 2-column split */
@media (min-width: 680px) {
  .rd-app.has-thread .rd-main {
    flex-direction: row;
  }
  .rd-app.has-thread .rd-feed-pane {
    flex: 0 0 var(--feed-pane-width, 46%);
    min-width: 260px;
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
}

/* Portrait phone (< 680px): Top/Bottom 2-row split when a thread is open (with horizontal resizer) */
@media (max-width: 679px) {
  .rd-app.has-thread .rd-main {
    flex-direction: column;
  }
  .rd-app.has-thread .rd-feed-pane {
    flex: 0 0 var(--mobile-feed-height, 46%);
    min-height: 0;
    max-height: 75%;
    border-bottom: 1px solid var(--border);
    width: 100%;
    overflow: hidden;
  }
  .rd-app.has-thread.mobile-comments-full .rd-feed-pane {
    border-bottom: none;
  }
  .rd-app.has-thread .rd-split-resizer {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 16px;
    height: 16px;
    width: 100%;
    margin: -8px 0;
    z-index: 25;
    cursor: row-resize;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    position: relative;
  }
  .rd-app.has-thread.mobile-comments-full .rd-split-resizer {
    flex: 0 0 calc(20px + env(safe-area-inset-top, 0px));
    height: calc(20px + env(safe-area-inset-top, 0px));
    margin: 0;
    padding-top: env(safe-area-inset-top, 0px);
    background: var(--bg-elevated);
  }
  .rd-app.has-thread .rd-split-resizer::after {
    content: '';
    width: 48px;
    height: 4px;
    border-radius: 999px;
    background: var(--border);
    transition: background 0.14s ease, width 0.14s ease, height 0.14s ease;
  }
  .rd-app.has-thread .rd-split-resizer:hover::after,
  .rd-app.has-thread .rd-split-resizer.dragging::after {
    background: var(--accent);
    width: 72px;
    height: 5px;
  }
  .rd-app.has-thread .rd-thread-pane .rd-header {
    padding-top: 8px;
    padding-bottom: 8px;
    min-height: 44px;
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

/* Feed & thread scroll containers */
.rd-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: scroll;
  -webkit-overflow-scrolling: touch;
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
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  display: block;
  border-radius: 10px;
  background: #000;
  border: 1px solid var(--border);
}
.rd-inline-img,
.rd-comment-body img,
.rd-thread-body img {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 360px;
  object-fit: contain;
  border-radius: 10px;
  margin: 8px 0;
  background: #08090c;
  border: 1px solid var(--border);
  cursor: zoom-in;
}
.rd-inline-img-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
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

/* Embedded external video player (YouTube, Vimeo, Streamable, Twitch) */
.rd-embed-shell {
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: #000;
  border: 1px solid var(--border);
  margin: 4px 0 6px;
  display: flex;
  flex-direction: column;
}
.rd-embed-shell.in-thread {
  margin: 10px 0;
  border-radius: 10px;
}
.rd-embed-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: var(--card-img-max-h, 420px);
  background: #08090c;
  overflow: hidden;
}
.rd-embed-stage.is-vertical {
  aspect-ratio: 9 / 14;
  max-height: min(var(--card-img-max-h, 420px), 520px);
}
.rd-embed-shell.in-thread .rd-embed-stage {
  max-height: 65vh;
}
.rd-embed-iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}
.rd-embed-facade {
  appearance: none;
  border: none;
  padding: 0;
  margin: 0;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background: #08090c;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rd-embed-poster {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.88;
}
.rd-embed-play-circle {
  position: relative;
  z-index: 2;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.72);
  border: 2px solid rgba(255, 255, 255, 0.85);
  color: #fff;
  font-size: 24px;
  padding-left: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
.rd-embed-facade:active .rd-embed-play-circle {
  transform: scale(0.92);
}
.rd-embed-provider-pill {
  position: absolute;
  left: 10px;
  top: 10px;
  z-index: 2;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.rd-embed-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
  font-size: 12.5px;
  font-weight: 600;
}
.rd-embed-footer-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--op-text);
  text-decoration: none;
}
.rd-embed-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.rd-autoplay-pill {
  appearance: none;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-dim);
  border-radius: 6px;
  padding: 2px 6px;
  height: 22px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}
.rd-autoplay-pill.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}
.rd-embed-domain {
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Rich external website link preview card (compact horizontal layout: crisp small thumb on left) */
.rd-ext-card {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: var(--bg-card);
  border: 1px solid var(--border);
  margin: 4px 0 6px;
  text-decoration: none;
  color: var(--text);
}
.rd-ext-card.in-thread {
  margin: 10px 0;
  border-radius: 10px;
}
.rd-ext-thumb-wrap {
  width: 88px;
  height: 88px;
  flex-shrink: 0;
  border-radius: 9px;
  background: #08090c;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
}
.rd-ext-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.rd-ext-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.rd-ext-domain {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--op-text);
}
.rd-ext-url {
  font-size: 12px;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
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
.rd-comment.is-flattened {
  padding-left: 0;
  border-left: none;
  margin-top: 4px;
}
.rd-reply-to {
  font-size: 11.5px;
  color: var(--text-dim);
  font-weight: 500;
}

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
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
}
.rd-carousel.in-thread {
  margin: 10px 0;
  border-radius: 10px;
}
.rd-carousel-track {
  display: flex;
  width: 100%;
  touch-action: pan-y;
  will-change: transform;
  transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}
.rd-carousel-track.dragging {
  transition: none;
}
.rd-carousel-slide {
  flex: 0 0 100%;
  width: 100%;
  height: var(--card-img-max-h, 420px);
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
  -webkit-user-drag: none;
  user-select: none;
  -webkit-user-select: none;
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
  z-index: 3;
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
  z-index: 3;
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

/* Configurable motion & smooth UI transitions */
.rd-app {
  --ease-ui: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-ui: 260ms;
  transition: background-color 0.24s ease, color 0.2s ease;
}
.rd-app[data-motion="bouncy"] {
  --ease-ui: cubic-bezier(0.34, 1.38, 0.64, 1);
  --dur-ui: 340ms;
}
.rd-app[data-motion="off"] {
  --ease-ui: linear;
  --dur-ui: 0ms;
}

@keyframes rdFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes rdSlideInLeft {
  from { transform: translateX(-100%); opacity: 0.7; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes rdSlideInRight {
  from { transform: translateX(100%); opacity: 0.85; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes rdSplitIn {
  from { transform: translateX(28px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes rdSplitUp {
  from { transform: translateY(28px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes rdFloatIn {
  from { transform: translateY(14px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes rdModalPop {
  from { transform: translateY(14px) scale(0.97); opacity: 0; }
  to { transform: translateY(0) scale(1); opacity: 1; }
}

/* Use backwards (never both/forwards) so WebKit drops transform layers after entrance and never freezes inner scrolling */
.rd-app:not([data-motion="off"]) .rd-backdrop {
  animation: rdFadeIn 180ms ease-out backwards;
}
.rd-app:not([data-motion="off"]) .rd-sidebar.open {
  animation: rdSlideInLeft var(--dur-ui) var(--ease-ui) backwards;
}
.rd-app:not([data-motion="off"]) .rd-quick-pill {
  animation: rdFloatIn 200ms var(--ease-ui) backwards;
}
.rd-app:not([data-motion="off"]) .rd-modal-overlay,
.rd-app:not([data-motion="off"]) .rd-lightbox {
  animation: rdFadeIn 180ms ease-out backwards;
}
.rd-app:not([data-motion="off"]) .rd-modal {
  animation: rdModalPop var(--dur-ui) var(--ease-ui) backwards;
}

@media (min-width: 680px) {
  .rd-app:not([data-motion="off"]):not(.is-resizing) .rd-feed-pane {
    transition: flex-basis var(--dur-ui) var(--ease-ui), max-width var(--dur-ui) var(--ease-ui);
  }
  .rd-app.has-thread:not([data-motion="off"]) .rd-thread-pane {
    animation: rdSplitIn var(--dur-ui) var(--ease-ui) backwards;
  }
}

@media (max-width: 679px) {
  .rd-app:not([data-motion="off"]):not(.is-resizing) .rd-feed-pane {
    transition: flex-basis var(--dur-ui) var(--ease-ui), max-height var(--dur-ui) var(--ease-ui);
  }
  .rd-app.has-thread:not([data-motion="off"]) .rd-thread-pane {
    animation: rdSplitUp var(--dur-ui) var(--ease-ui) backwards;
  }
}

.rd-app[data-motion="off"] *,
.rd-app[data-motion="off"] *::before,
.rd-app[data-motion="off"] *::after {
  animation-duration: 0ms !important;
  transition-duration: 0ms !important;
}
`;
