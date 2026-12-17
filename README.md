# Reddittor

An ad-free, read-only Reddit client userscript built for **iPhone & iPad Safari**—with **zero backend**, **zero API keys**, and **zero Xcode**.

## What It Fixes
- **No ads:** Strips `<shreddit-ad-post>`, promoted posts, and "Open in Reddit app" nags.
- **Never forced back to top:** On iPad, posts open side-by-side in a split view; on iPhone, posts open in a slide-over sheet (swipe from left edge to dismiss) while your feed stays frozen in memory and saves its exact scroll position & top post ID in `localStorage`.
- **Follow specific subreddits:** Manage your own local list of followed subreddits, browse them individually or combined ("All Followed"), and transfer your list between iPhone & iPad with one-tap JSON Export/Import.
- **Fast comment reading:**
  - Tap anywhere on a comment to collapse/expand its entire branch (`+N replies`) with Apollo-style color-coded depth lines.
  - **OP Filter (`OP · N`):** One tap shows only OP's comments **plus their parent comment context**.
  - **Floating `↑` / `↓` buttons:** Jump smoothly between top-level comments.
  - **Collapse All / Expand All**, **Search comments**, and **Hide AutoModerator**.

## Install on iPhone & iPad (Safari)
1. Enable **GitHub Pages** in this repo's Settings → Pages → Source: **GitHub Actions**.
2. Install the free, open-source **[Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887)** extension from the App Store on your iPhone / iPad.
3. Enable it in **Settings → Safari → Extensions → Userscripts** and allow it on `reddit.com`.
4. Open `https://ericbklok.github.io/reddittor/reddittor.user.js` in Safari, tap the **Userscripts** extension icon, and tap **Tap to install**.
5. Visit `https://www.reddit.com` in Safari (tip: keep it in a **Pinned Tab** or dedicated **Reddit Tab Group**).

## Local Development
```bash
npm install
npm run typecheck
npm test
npm run build
```

The build outputs:
- `dist/reddittor.user.js` — the self-contained Safari userscript
- `dist/index.html` — the GitHub Pages install page
