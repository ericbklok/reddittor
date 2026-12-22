/**
 * Canonical key for deduplicating media URLs across Reddit's CDN variants
 * (e.g. `preview.redd.it/title-slug-v0-abc123.jpg?width=640` vs `i.redd.it/abc123.png`).
 */
export function mediaAssetKey(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (host === 'i.redd.it' || host === 'preview.redd.it') {
      const filename = path.split('/').pop() || path;
      // Strip extension (.jpg, .jpeg, .png, .webp, .gif)
      const base = filename.replace(/\.[a-z0-9]{2,5}$/i, '');
      // Reddit preview URLs often embed a post title slug: `<slug>-v0-<mediaId>`
      const slugMatch = base.match(/-v\d+-([a-z0-9_-]+)$/i);
      const mediaId = (slugMatch ? slugMatch[1] : base).toLowerCase();
      if (mediaId) {
        return `redd.it/${mediaId}`;
      }
    }

    return `${host}${path}`.toLowerCase();
  } catch {
    return (url.split('?')[0] ?? url).toLowerCase();
  }
}

function mediaUrlQualityScore(url: string): number {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    // Direct full-res i.redd.it beats width-constrained preview.redd.it
    if (host === 'i.redd.it') return 100000;
    const widthParam = Number(parsed.searchParams.get('width') || 0);
    if (Number.isFinite(widthParam) && widthParam > 0) return widthParam;
    // Preview URL without width restriction is typically full source resolution
    return 50000;
  } catch {
    return 0;
  }
}

/**
 * Deduplicate an array of image URLs by canonical media asset key,
 * preserving first-seen slide order while keeping the highest-resolution variant.
 */
export function dedupeMediaUrls(urls: string[]): string[] {
  const result: string[] = [];
  const keyToIndex = new Map<string, number>();

  for (const raw of urls) {
    const clean = raw.replace(/&amp;/g, '&').trim();
    if (!clean) continue;
    const key = mediaAssetKey(clean);
    const existingIdx = keyToIndex.get(key);
    if (existingIdx === undefined) {
      keyToIndex.set(key, result.length);
      result.push(clean);
    } else if (mediaUrlQualityScore(clean) > mediaUrlQualityScore(result[existingIdx])) {
      result[existingIdx] = clean;
    }
  }

  return result;
}
