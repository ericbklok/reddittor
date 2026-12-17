const ALLOWED_TAGS = new Set([
  'P', 'BR', 'HR', 'A', 'STRONG', 'B', 'EM', 'I', 'DEL', 'S', 'U', 'SUP', 'SUB',
  'CODE', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'SPAN', 'DIV', 'IMG',
]);

const DROP_CONTENT_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'NOSCRIPT', 'FORM']);

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, 'https://www.reddit.com');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitize Reddit rich-text HTML into safe, minimal HTML suitable for
 * dangerouslySetInnerHTML inside our Shadow DOM reader.
 */
export function sanitizeRedditHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const tag = el.tagName.toUpperCase();

        if (DROP_CONTENT_TAGS.has(tag)) {
          el.remove();
          continue;
        }

        if (!ALLOWED_TAGS.has(tag)) {
          // Unwrap disallowed container tags while preserving their text/children
          walk(el);
          while (el.firstChild) {
            el.parentNode?.insertBefore(el.firstChild, el);
          }
          el.remove();
          continue;
        }

        // Strip all attributes except safe allowlisted ones
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (tag === 'A' && name === 'href' && isSafeUrl(attr.value)) {
            el.setAttribute('href', attr.value.startsWith('/') ? `https://www.reddit.com${attr.value}` : attr.value);
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          } else if (tag === 'IMG' && name === 'src' && isSafeUrl(attr.value)) {
            el.setAttribute('loading', 'lazy');
          } else if (tag === 'IMG' && name === 'alt') {
            // keep alt
          } else if (name === 'target' || name === 'rel' || name === 'loading') {
            // handled above
          } else {
            el.removeAttribute(attr.name);
          }
        }

        walk(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  walk(root);
  return root.innerHTML.trim();
}
