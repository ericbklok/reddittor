import { render } from 'preact';
import { App } from './components/App';
import { APP_STYLES } from './styles';

const HOST_ID = 'reddittor-shadow-host';
const HIDE_STYLE_ID = 'reddittor-page-hide-style';

function stripRedditAppBanner(): void {
  document.querySelectorAll('meta[name="apple-itunes-app"]').forEach((el) => el.remove());
}

function ensureEdgeToEdgeViewport(): void {
  stripRedditAppBanner();
  const head = document.head || document.documentElement;
  if (!head) return;
  const existing = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]'));
  if (existing.length === 0) {
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    head.appendChild(meta);
    return;
  }
  const primary = existing[0];
  for (let i = 1; i < existing.length; i++) {
    existing[i].remove();
  }
  const content = primary.getAttribute('content') || 'width=device-width, initial-scale=1';
  if (!/viewport-fit\s*=\s*cover/i.test(content)) {
    const cleaned = content.replace(/,?\s*viewport-fit\s*=\s*[^,]*/gi, '').trim();
    primary.setAttribute(
      'content',
      cleaned
        ? `${cleaned}, viewport-fit=cover`
        : 'width=device-width, initial-scale=1, viewport-fit=cover'
    );
  }
}

// Run immediately at document-start so Safari parses viewport-fit=cover before first paint
// and never renders the "Open in Reddit App" Smart App Banner.
ensureEdgeToEdgeViewport();
if (typeof MutationObserver !== 'undefined' && document.documentElement) {
  const headObserver = new MutationObserver(() => {
    ensureEdgeToEdgeViewport();
  });
  headObserver.observe(document.documentElement, { childList: true, subtree: true });
  const stopObserving = () => {
    ensureEdgeToEdgeViewport();
    headObserver.disconnect();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', stopObserving, { once: true });
  } else {
    window.setTimeout(stopObserving, 1500);
  }
}

function mountReddittor(): void {
  if (document.getElementById(HOST_ID)) return;

  ensureEdgeToEdgeViewport();

  const hideStyleEl = document.createElement('style');
  hideStyleEl.id = HIDE_STYLE_ID;
  (document.head || document.documentElement).appendChild(hideStyleEl);

  const host = document.createElement('div');
  host.id = HOST_ID;
  (document.body || document.documentElement).appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = APP_STYLES;
  shadow.appendChild(styleEl);

  const appContainer = document.createElement('div');
  shadow.appendChild(appContainer);

  let isReaderActive = true;

  // Prevent Reddit's hidden background SPA listeners on document/window from calling
  // preventDefault() on our touch/wheel events and freezing iOS Safari scrolling.
  const isolateScrollEvent = (e: Event) => {
    if (isReaderActive) {
      e.stopPropagation();
    }
  };
  host.addEventListener('touchstart', isolateScrollEvent, { passive: true });
  host.addEventListener('touchmove', isolateScrollEvent, { passive: true });
  host.addEventListener('touchend', isolateScrollEvent, { passive: true });
  host.addEventListener('wheel', isolateScrollEvent, { passive: true });

  const applyHostMode = (active: boolean) => {
    if (active) {
      ensureEdgeToEdgeViewport();
      // Keep <body> rendered (never display:none) so iOS Safari draws edge-to-edge into
      // the Dynamic Island / notch area. When split-pane mode is active (data-rd-split-lock),
      // lock html/body overflow so outer window rubber-banding never steals touches from inner panes.
      hideStyleEl.textContent =
        `html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; min-height: 100% !important; height: auto !important; overflow-y: visible !important; position: static !important; } ` +
        `html[data-rd-split-lock="1"], html[data-rd-split-lock="1"] body { height: 100% !important; overflow: hidden !important; overscroll-behavior: none !important; } ` +
        `body > *:not(#${HOST_ID}) { display: none !important; }`;
      host.style.cssText =
        'display:block;position:relative;width:100%;min-height:100dvh;z-index:2147483647;';
      document.querySelectorAll('video').forEach((v) => {
        try {
          v.pause();
        } catch {
          // ignore
        }
      });
    } else {
      hideStyleEl.textContent = '';
      host.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    }
  };

  const renderState = () => {
    applyHostMode(isReaderActive);
    if (isReaderActive) {
      render(
        <App
          onViewOriginalReddit={() => {
            isReaderActive = false;
            renderState();
          }}
        />,
        appContainer
      );
    } else {
      render(
        <button
          type="button"
          class="rd-restore-fab"
          onClick={() => {
            isReaderActive = true;
            renderState();
          }}
        >
          ← Back to Reddittor
        </button>,
        appContainer
      );
    }
  };

  renderState();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountReddittor, { once: true });
} else {
  mountReddittor();
}
