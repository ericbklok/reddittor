import { render } from 'preact';
import { App } from './components/App';
import { APP_STYLES } from './styles';

const HOST_ID = 'reddittor-shadow-host';

function mountReddittor(): void {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = APP_STYLES;
  shadow.appendChild(styleEl);

  const appContainer = document.createElement('div');
  shadow.appendChild(appContainer);

  let isReaderActive = true;

  const setOriginalPageHidden = (hidden: boolean) => {
    if (!document.body) return;
    document.body.style.overflow = hidden ? 'hidden' : '';
    if (hidden) {
      document.querySelectorAll('video').forEach((v) => {
        try {
          v.pause();
        } catch {
          // ignore
        }
      });
    }
  };

  const renderState = () => {
    setOriginalPageHidden(isReaderActive);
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
