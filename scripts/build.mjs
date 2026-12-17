import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));

const PAGES_BASE_URL = 'https://ericbklok.github.io/reddittor';
const USERSCRIPT_URL = `${PAGES_BASE_URL}/reddittor.user.js`;

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         Reddittor
// @namespace    https://github.com/ericbklok/reddittor
// @version      ${pkg.version}
// @description  Ad-free, read-only Reddit client for iPhone and iPad Safari with persistent scroll, subreddit following, collapsible comments, and OP filtering.
// @author       ericbklok
// @match        https://www.reddit.com/*
// @match        https://reddit.com/*
// @exclude      https://www.reddit.com/login*
// @exclude      https://www.reddit.com/register*
// @exclude      https://www.reddit.com/svc/*
// @grant        none
// @run-at       document-start
// @noframes
// @updateURL    ${USERSCRIPT_URL}
// @downloadURL  ${USERSCRIPT_URL}
// ==/UserScript==
`;

mkdirSync(resolve(rootDir, 'dist'), { recursive: true });

await esbuild.build({
  entryPoints: [resolve(rootDir, 'src/index.tsx')],
  bundle: true,
  format: 'iife',
  target: ['safari15', 'ios15'],
  minify: false,
  banner: {
    js: USERSCRIPT_BANNER,
  },
  outfile: resolve(rootDir, 'dist/reddittor.user.js'),
});

const landingHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
  <meta http-equiv="Pragma" content="no-cache" />
  <title>Reddittor — Clean Read-Only Reddit for iPhone &amp; iPad Safari</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
      background: #0f1115;
      color: #f0f2f6;
      margin: 0;
      padding: 32px 20px;
      line-height: 1.55;
    }
    main { max-width: 640px; margin: 0 auto; }
    h1 { color: #ff5722; margin-bottom: 6px; }
    .card {
      background: #171a21;
      border: 1px solid #2a303d;
      border-radius: 14px;
      padding: 20px;
      margin: 20px 0;
    }
    .btn {
      display: inline-block;
      background: #ff5722;
      color: #fff;
      text-decoration: none;
      font-weight: 700;
      padding: 12px 20px;
      border-radius: 10px;
      margin-top: 8px;
    }
    ol { padding-left: 20px; }
    li { margin: 8px 0; }
    code {
      background: #252a36;
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 0.9em;
    }
    a { color: #60a5fa; }
  </style>
</head>
<body>
  <main>
    <h1>Reddittor</h1>
    <p>Ad-free, read-only Reddit client for iPhone &amp; iPad Safari — zero backend, zero ads, never forced back to the top of your feed, with collapsible comments and OP filtering.</p>

    <div class="card">
      <h2>Install / Update on iPhone &amp; iPad (Safari)</h2>
      <ol>
        <li>Install <a href="https://apps.apple.com/app/stay-for-safari/id1591620171">Stay</a> (recommended) or <a href="https://apps.apple.com/us/app/userscripts/id1463298887">Userscripts</a> from the App Store.</li>
        <li>Enable the extension in <strong>Settings → Safari → Extensions</strong> and allow it on <code>reddit.com</code>.</li>
        <li>Tap the button below in Safari (cache-busted so you always get the latest build):</li>
      </ol>
      <a id="install-link" class="btn" href="./reddittor.user.js?v=${pkg.version}">Install / Update reddittor.user.js (v${pkg.version})</a>
    </div>

    <div class="card">
      <h2>Features</h2>
      <ul>
        <li><strong>Zero ads</strong> — promoted posts and "Open in app" nags are stripped out.</li>
        <li><strong>Persistent feed scroll</strong> — iPad split view and iPhone slide-over sheets keep your feed frozen where you left it.</li>
        <li><strong>Offline Mode</strong> — download feeds, comments, and images locally up to a configurable cache size.</li>
        <li><strong>Fast comment reading</strong> — tap to collapse threads, one-tap <strong>OP filter</strong> (with parent context), comment search, and floating next/prev top-level comment jump buttons.</li>
      </ul>
    </div>
  </main>
  <script>
    (function () {
      var link = document.getElementById('install-link');
      if (link) {
        link.href = './reddittor.user.js?v=${pkg.version}&t=' + Date.now();
      }
    })();
  </script>
</body>
</html>
`;

writeFileSync(resolve(rootDir, 'dist/index.html'), landingHtml, 'utf8');
console.log(`Built dist/reddittor.user.js (v${pkg.version}) and dist/index.html`);
