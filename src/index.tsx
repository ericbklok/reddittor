import { render } from 'preact';
import { App } from './components/App';
import { APP_STYLES } from './styles';

const HOST_ID = 'reddittor-shadow-host';
const HIDE_STYLE_ID = 'reddittor-page-hide-style';

function mountReddittor(): void {
  if (document.getElementById(HOST_ID)) return;

  const hideStyleEl = document.createElement('style');
  hideStyleEl.id = HIDE_STYLE_ID;
  (document.head || document.documentElement).appendChild(hideStyleEl);

  const host = document.createElement('div');
  host.id = HOST_ID;
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = APP_STYLES;
  shadow.appendChild(styleEl);

  const appContainer = document.createElement('div');
  shadow.appendChild(appContainer);

  let isReaderActive = true;

  const applyHostMode = (active: boolean) => {
    if (active) {
      // Hide Reddit's underlying body so the document height matches Reddittor's feed,
      // allowing native window scrolling to auto-collapse iOS/iPadOS Safari's toolbar.
      hideStyleEl.textContent =
        'body { display: none !important; } html { margin: 0 !important; padding: 0 !important; background: #0f1115 !important; }';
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
