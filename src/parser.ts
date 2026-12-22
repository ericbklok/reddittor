import { sanitizeRedditHtml } from './sanitize';
import { dedupeMediaUrls } from './utils/media';
import type { CommentNode, FeedPage, MoreCommentsStub, Post, ThreadData } from './types';

function parseOptionalInt(val: string | null | undefined): number | null {
  if (val === null || val === undefined || val.trim() === '') return null;
  const cleaned = val.trim().replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function isTruthyAttr(el: Element, ...names: string[]): boolean {
  for (const name of names) {
    if (el.hasAttribute(name)) {
      const val = el.getAttribute(name);
      if (val === '' || val === 'true' || val === '1' || val === name) return true;
    }
  }
  return false;
}

function extractDomain(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url, 'https://www.reddit.com');
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

function normalizePostType(raw: string | null, contentHref?: string, mediaUrls?: string[]): Post['postType'] {
  const lower = (raw ?? '').toLowerCase();
  if (lower === 'text' || lower === 'self') return 'text';
  if (lower === 'image') return 'image';
  if (lower === 'gallery' || (mediaUrls && mediaUrls.length > 1)) return 'gallery';
  if (lower === 'video' || lower === 'hosted:video' || lower === 'gif') return 'video';
  if (lower === 'link' || lower === 'crosspost') return 'link';
  if (mediaUrls && mediaUrls.length === 1) return 'image';
  if (contentHref && !contentHref.includes('reddit.com/r/')) return 'link';
  return 'unknown';
}

function isNonContentImageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.startsWith('data:') ||
    lower.includes('communityicon') ||
    lower.includes('styles.redditmedia.com') ||
    lower.includes('emoji.redditmedia.com') ||
    lower.includes('redditstatic.com') ||
    lower.includes('award_images') ||
    lower.includes('snoovatar') ||
    lower.includes('favicon') ||
    lower.includes('/avatar') ||
    lower.includes('blur=')
  );
}

function pickHighestResFromSrcset(srcset?: string | null): string | null {
  if (!srcset) return null;
  let bestUrl: string | null = null;
  let bestScore = -1;
  for (const part of srcset.split(',')) {
    const tokens = part.trim().split(/\s+/);
    const url = tokens[0]?.replace(/&amp;/g, '&').trim();
    if (!url || isNonContentImageUrl(url)) continue;
    const desc = tokens[1] ?? '';
    let score = 0;
    const wMatch = desc.match(/^(\d+)w$/i);
    const xMatch = desc.match(/^(\d+(?:\.\d+)?)x$/i);
    if (wMatch) score = Number(wMatch[1]);
    else if (xMatch) score = Number(xMatch[1]) * 1000;
    if (score >= bestScore) {
      bestScore = score;
      bestUrl = url;
    }
  }
  return bestUrl;
}

function isDecorativeOrBackdropImg(img: Element): boolean {
  if (img.getAttribute('aria-hidden') === 'true') return true;
  if ((img.getAttribute('role') || '').toLowerCase() === 'presentation') return true;
  const cls = (img.getAttribute('class') || '').toLowerCase();
  const style = (img.getAttribute('style') || '').toLowerCase();
  const alt = (img.getAttribute('alt') || '').toLowerCase();
  if (
    cls.includes('blur') ||
    cls.includes('bg-blur') ||
    cls.includes('opacity-30') ||
    cls.includes('opacity-25') ||
    cls.includes('opacity-20') ||
    style.includes('blur(') ||
    alt.includes('avatar') ||
    alt.includes('icon')
  ) {
    return true;
  }
  const wAttr = parseOptionalInt(img.getAttribute('width'));
  const hAttr = parseOptionalInt(img.getAttribute('height'));
  if (wAttr !== null && hAttr !== null && wAttr > 0 && hAttr > 0 && wAttr < 200 && hAttr < 200) {
    return true;
  }
  return false;
}

function getBestImgUrl(img: Element): string | null {
  const raw =
    pickHighestResFromSrcset(img.getAttribute('srcset') || img.getAttribute('data-lazy-srcset')) ||
    img.getAttribute('src') ||
    img.getAttribute('data-lazy-src');
  if (!raw) return null;
  const trimmed = raw.replace(/&amp;/g, '&').trim();
  if (!trimmed || isNonContentImageUrl(trimmed)) return null;
  return trimmed;
}

function extractPostMedia(postEl: Element): {
  mediaUrls: string[];
  thumbnailUrl?: string;
  videoUrl?: string;
  videoHlsUrl?: string;
  videoPosterUrl?: string;
  isGif?: boolean;
} {
  const rawUrls: string[] = [];

  const addUrl = (raw?: string | null) => {
    if (!raw) return;
    const trimmed = raw.replace(/&amp;/g, '&').trim();
    if (!trimmed || isNonContentImageUrl(trimmed)) return;
    rawUrls.push(trimmed);
  };

  // Only inspect dedicated media containers (never avatars/icons/flairs in the post header)
  const mediaContainer = postEl.querySelector('gallery-carousel, [slot="post-media-container"]');
  if (mediaContainer) {
    // Shreddit <gallery-carousel> wraps each slide in an <li> that often contains BOTH
    // a blurred backdrop <img> and the foreground <img>. Pick at most one foreground image per slide.
    const gallerySlides =
      mediaContainer.tagName.toLowerCase() === 'gallery-carousel'
        ? Array.from(mediaContainer.querySelectorAll('li'))
        : Array.from(mediaContainer.querySelectorAll('gallery-carousel li'));

    if (gallerySlides.length > 0) {
      for (const slide of gallerySlides) {
        const slideUrls = Array.from(slide.querySelectorAll('img'))
          .filter((img) => !isDecorativeOrBackdropImg(img))
          .map((img) => getBestImgUrl(img))
          .filter((u): u is string => Boolean(u));
        const dedupedSlide = dedupeMediaUrls(slideUrls);
        if (dedupedSlide[0]) addUrl(dedupedSlide[0]);
      }
    } else {
      const imgs = mediaContainer.querySelectorAll('img');
      for (const img of Array.from(imgs)) {
        if (isDecorativeOrBackdropImg(img)) continue;
        const bestSrc = getBestImgUrl(img);
        if (bestSrc) addUrl(bestSrc);
      }
    }
  }

  const urls = dedupeMediaUrls(rawUrls);

  // Fallback: content-href pointing directly to an image
  const contentHref = postEl.getAttribute('content-href');
  if (urls.length === 0 && contentHref && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(contentHref)) {
    const cleanHref = contentHref.replace(/&amp;/g, '&').trim();
    if (cleanHref && !isNonContentImageUrl(cleanHref)) {
      urls.push(cleanHref);
    }
  }

  // Video / GIF player
  const player = postEl.querySelector('shreddit-player, shreddit-player-2, video');
  const playerSrc = player?.getAttribute('src') || player?.querySelector('source')?.getAttribute('src') || undefined;
  const videoHlsUrl = playerSrc && playerSrc.includes('.m3u8') ? playerSrc : undefined;
  const videoUrl = playerSrc && !playerSrc.includes('.m3u8') ? playerSrc : undefined;
  const videoPosterUrl = player?.getAttribute('poster') || undefined;
  const isGif =
    postEl.getAttribute('post-type')?.toLowerCase() === 'gif' ||
    Boolean(player?.hasAttribute('gif')) ||
    Boolean(contentHref && /\.gif(\?|$)/i.test(contentHref));

  // Thumbnail fallback
  const thumbImg = postEl.querySelector('[slot="thumbnail"] img');
  const rawThumb = thumbImg?.getAttribute('src');
  const validThumb = rawThumb && !isNonContentImageUrl(rawThumb) ? rawThumb : undefined;
  const thumbnailUrl = urls[0] || videoPosterUrl || validThumb;

  return { mediaUrls: urls, thumbnailUrl, videoUrl, videoHlsUrl, videoPosterUrl, isGif };
}

function extractPostBodyHtml(postEl: Element): string | undefined {
  const bodyEl =
    postEl.querySelector('[slot="text-body"] [id$="-post-rtjson-content"]') ??
    postEl.querySelector('[slot="text-body"]') ??
    postEl.querySelector('[id$="-post-rtjson-content"]');
  if (!bodyEl) return undefined;
  const sanitized = sanitizeRedditHtml(bodyEl.innerHTML);
  return sanitized || undefined;
}

/**
 * Parse a single `<shreddit-post>` element into a `Post` model.
 * Returns `null` for ads/promoted posts or malformed nodes.
 */
export function parsePostElement(postEl: Element): Post | null {
  const tag = postEl.tagName.toLowerCase();
  if (tag === 'shreddit-ad-post' || postEl.closest('shreddit-ad-post')) return null;
  if (isTruthyAttr(postEl, 'promoted', 'is-promoted')) return null;

  const id = postEl.getAttribute('id') || postEl.getAttribute('post-id') || '';
  const permalink = postEl.getAttribute('permalink') || '';
  const title =
    postEl.getAttribute('post-title')?.trim() ||
    postEl.querySelector('[slot="title"]')?.textContent?.trim() ||
    '';

  if (!id && !permalink) return null;
  if (!title) return null;

  const subPrefixed =
    postEl.getAttribute('subreddit-prefixed-name') ||
    postEl.getAttribute('subreddit-name') ||
    '';
  const subreddit = subPrefixed.replace(/^r\//i, '') || (permalink.match(/^\/r\/([^/]+)/i)?.[1] ?? '');
  const subredditIconUrl = postEl.getAttribute('icon') || undefined;

  const author = (postEl.getAttribute('author') || '[deleted]').replace(/^u\//i, '');
  const contentHref = postEl.getAttribute('content-href') || undefined;
  const domain = postEl.getAttribute('domain') || extractDomain(contentHref);
  const { mediaUrls, thumbnailUrl, videoUrl, videoHlsUrl, videoPosterUrl, isGif } = extractPostMedia(postEl);
  const bodyHtml = extractPostBodyHtml(postEl);
  const rawBodyText = postEl.querySelector('[slot="text-body"]')?.textContent?.trim();
  const bodyPreviewText = rawBodyText ? rawBodyText.replace(/\s+/g, ' ').slice(0, 280) : undefined;

  const flairEl = postEl.querySelector('shreddit-post-flair, [slot="post-flair"]');
  const flair = flairEl?.textContent?.trim() || undefined;

  return {
    id: id || permalink,
    title,
    author,
    subreddit,
    subredditIconUrl,
    permalink: permalink.startsWith('/') ? permalink : `/${permalink}`,
    contentHref,
    domain,
    score: parseOptionalInt(postEl.getAttribute('score')),
    commentCount: parseOptionalInt(postEl.getAttribute('comment-count')),
    createdTimestamp: postEl.getAttribute('created-timestamp') || postEl.querySelector('faceplate-timeago')?.getAttribute('ts') || undefined,
    postType: normalizePostType(postEl.getAttribute('post-type'), contentHref, mediaUrls),
    bodyHtml,
    bodyPreviewText,
    thumbnailUrl,
    mediaUrls,
    videoUrl,
    videoHlsUrl,
    videoPosterUrl,
    isGif,
    flair,
    isStickied: isTruthyAttr(postEl, 'stickied', 'is-stickied'),
    isNsfw: isTruthyAttr(postEl, 'nsfw', 'is-nsfw'),
    isSpoiler: isTruthyAttr(postEl, 'spoiler', 'is-spoiler'),
  };
}

/**
 * Parse a subreddit or multireddit listing HTML document into posts + nextPageUrl.
 * Automatically filters out all ads and promoted posts.
 */
export function parsePostsFromDocument(doc: Document): FeedPage {
  const posts: Post[] = [];
  const seenIds = new Set<string>();

  const postElements = doc.querySelectorAll('shreddit-post');
  for (const el of Array.from(postElements)) {
    const parsed = parsePostElement(el);
    if (parsed && !seenIds.has(parsed.id)) {
      seenIds.add(parsed.id);
      posts.push(parsed);
    }
  }

  // Extract next pagination partial URL (e.g. /svc/shreddit/community-more-posts/...)
  let nextPageUrl: string | null = null;
  const partials = doc.querySelectorAll('faceplate-partial[src]');
  for (const p of Array.from(partials)) {
    const src = p.getAttribute('src') || '';
    if (src.includes('community-more-posts') || src.includes('feeds/') || src.includes('after=')) {
      nextPageUrl = src;
      break;
    }
  }

  // Fallback: look for a "next" link with ?after=
  if (!nextPageUrl) {
    const nextLink = doc.querySelector('a[href*="after="]');
    if (nextLink) {
      nextPageUrl = nextLink.getAttribute('href');
    }
  }

  return { posts, nextPageUrl };
}

/**
 * Find lazy-loaded Shreddit feed `<faceplate-partial src="...">` URLs inside an SSR HTML document.
 */
export function findFeedPartialUrls(doc: Document): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const partials = doc.querySelectorAll('faceplate-partial[src]');
  for (const p of Array.from(partials)) {
    const src = p.getAttribute('src')?.trim() || '';
    if (!src || seen.has(src)) continue;
    const isFeedPartial =
      src.includes('/svc/shreddit/feeds/') ||
      src.includes('/svc/shreddit/community-more-posts/') ||
      src.includes('/svc/shreddit/feed') ||
      Boolean(p.closest('shreddit-feed'));
    if (isFeedPartial) {
      seen.add(src);
      urls.push(src);
    }
  }
  return urls;
}

/**
 * Find the comment body element strictly owned by `commentEl` (never stealing
 * text from a nested child `<shreddit-comment>`).
 */
function findOwnedCommentBody(commentEl: Element): Element | null {
  const candidates = commentEl.querySelectorAll('[slot="comment"], [id$="-comment-rtjson-content"], [id$="-post-rtjson-content"]');
  for (const candidate of Array.from(candidates)) {
    if (candidate.closest('shreddit-comment') === commentEl) {
      return candidate;
    }
  }
  return null;
}

function parseSingleCommentElement(commentEl: Element, opAuthor?: string): CommentNode | null {
  const id = commentEl.getAttribute('thingid') || commentEl.getAttribute('id') || '';
  if (!id) return null;

  const rawAuthor = (commentEl.getAttribute('author') || '[deleted]').replace(/^u\//i, '');
  const isDeleted =
    rawAuthor === '[deleted]' ||
    isTruthyAttr(commentEl, 'is-author-deleted', 'deleted', 'is-comment-deleted');

  const bodyEl = findOwnedCommentBody(commentEl);
  const rawHtml = bodyEl ? bodyEl.innerHTML : '';
  const bodyHtml = rawHtml ? sanitizeRedditHtml(rawHtml) : isDeleted ? '<p><em>[deleted]</em></p>' : '';
  const bodyText = (bodyEl?.textContent || (isDeleted ? '[deleted]' : '')).trim();

  const depth = parseOptionalInt(commentEl.getAttribute('depth')) ?? 0;
  const score = parseOptionalInt(commentEl.getAttribute('score'));
  const parentId = commentEl.getAttribute('parentid') || undefined;
  const permalink = commentEl.getAttribute('permalink') || undefined;

  let createdTimestamp = commentEl.getAttribute('created') || commentEl.getAttribute('created-timestamp') || undefined;
  if (!createdTimestamp) {
    const timeagos = commentEl.querySelectorAll('faceplate-timeago, time');
    for (const t of Array.from(timeagos)) {
      if (t.closest('shreddit-comment') === commentEl) {
        createdTimestamp = t.getAttribute('ts') || t.getAttribute('datetime') || undefined;
        break;
      }
    }
  }

  const isOP =
    isTruthyAttr(commentEl, 'is-op', 'is-submitter') ||
    (Boolean(opAuthor) && opAuthor !== '[deleted]' && rawAuthor.toLowerCase() === opAuthor!.toLowerCase());

  const isStickied = isTruthyAttr(commentEl, 'is-stickied', 'stickied');

  return {
    id,
    parentId,
    author: rawAuthor,
    score,
    createdTimestamp,
    permalink,
    depth,
    bodyHtml,
    bodyText,
    isOP,
    isDeleted,
    isStickied,
    children: [],
    moreStubs: [],
  };
}

function extractMoreStubs(
  root: ParentNode,
  postPermalink?: string,
  linkId?: string
): MoreCommentsStub[] {
  const stubs: MoreCommentsStub[] = [];
  const partials = root.querySelectorAll('faceplate-partial[src*="more-comments"]');
  let idx = 0;
  for (const el of Array.from(partials)) {
    const src = el.getAttribute('src');
    if (!src) continue;
    const ownerComment = el.parentElement?.closest('shreddit-comment');
    const parentId = ownerComment?.getAttribute('thingid') || undefined;
    const parentDepth = parseOptionalInt(ownerComment?.getAttribute('depth'));
    const depth = parentDepth !== null ? parentDepth + 1 : 0;

    // Shreddit more-comments partials use method="post" with a hidden <input name="cursor" value="...">
    const cursorInput = el.querySelector('input[name="cursor"]');
    const cursor = cursorInput?.getAttribute('value')?.trim() || undefined;
    const methodAttr = el.getAttribute('method')?.trim().toLowerCase();
    const method: 'GET' | 'POST' = methodAttr === 'post' || Boolean(cursor) ? 'POST' : 'GET';

    const countAttr = el.querySelector('faceplate-number[number]')?.getAttribute('number')?.trim();
    const rawText = el.textContent?.replace(/\s+/g, ' ').trim() || '';
    let label = rawText;
    if (countAttr && /^\d+$/.test(countAttr)) {
      if (!rawText || /^more replies$/i.test(rawText)) {
        label = `${countAttr} more ${countAttr === '1' ? 'reply' : 'replies'}`;
      } else if (/^more comments$/i.test(rawText) || /^view more comments$/i.test(rawText)) {
        label = `Load ${countAttr} more ${countAttr === '1' ? 'comment' : 'comments'}`;
      } else if (!rawText.includes(countAttr)) {
        label = `${countAttr} ${rawText}`;
      }
    }
    if (!label || label.length > 60) {
      label = parentId ? 'Load more replies' : 'Load more comments';
    }

    const cursorTag = cursor ? `-${cursor.slice(0, 12)}` : '';
    stubs.push({
      id: `more-${idx++}${cursorTag}-${src.slice(-16)}`,
      src,
      label,
      depth,
      parentId,
      postPermalink,
      linkId,
      cursor,
      method,
    });
  }
  return stubs;
}

function collectElementsIncludingTemplates(root: ParentNode, selector: string): Element[] {
  const results: Element[] = Array.from(root.querySelectorAll(selector));
  const templates = root.querySelectorAll('template');
  for (const tpl of Array.from(templates)) {
    const content = (tpl as HTMLTemplateElement).content;
    if (content) {
      results.push(...collectElementsIncludingTemplates(content, selector));
    }
  }
  return results;
}

/**
 * Parse a forest of `<shreddit-comment>` elements from a document or partial.
 * Supports both nested `<shreddit-comment>` DOM hierarchy and flat `parentid` linking.
 */
export function parseCommentsFromDocument(
  doc: Document,
  opAuthor?: string,
  postPermalink?: string,
  linkId?: string
): {
  comments: CommentNode[];
  topLevelMoreStubs: MoreCommentsStub[];
} {
  const allEls = collectElementsIncludingTemplates(doc, 'shreddit-comment');
  const nodeMap = new Map<string, CommentNode>();
  const orderedNodes: CommentNode[] = [];
  const domParentMap = new Map<string, string>();

  for (const el of allEls) {
    const node = parseSingleCommentElement(el, opAuthor);
    if (!node || nodeMap.has(node.id)) continue;
    nodeMap.set(node.id, node);
    orderedNodes.push(node);

    const parentCommentEl = el.parentElement?.closest('shreddit-comment');
    const domParentId = parentCommentEl?.getAttribute('thingid') || parentCommentEl?.getAttribute('id');
    if (domParentId) {
      domParentMap.set(node.id, domParentId);
    }
  }

  const roots: CommentNode[] = [];
  for (const node of orderedNodes) {
    const parentKey = domParentMap.get(node.id) ?? node.parentId;
    if (parentKey && nodeMap.has(parentKey) && parentKey !== node.id) {
      nodeMap.get(parentKey)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // Attach "load more comments" stubs to their owning comment or to top-level
  const allStubs = extractMoreStubs(doc, postPermalink, linkId);
  for (const tpl of Array.from(doc.querySelectorAll('template'))) {
    const content = (tpl as HTMLTemplateElement).content;
    if (content) {
      allStubs.push(...extractMoreStubs(content, postPermalink, linkId));
    }
  }
  const topLevelMoreStubs: MoreCommentsStub[] = [];
  for (const stub of allStubs) {
    if (stub.parentId && nodeMap.has(stub.parentId)) {
      nodeMap.get(stub.parentId)!.moreStubs.push(stub);
    } else {
      topLevelMoreStubs.push(stub);
    }
  }

  return { comments: roots, topLevelMoreStubs };
}

/**
 * Parse a full Reddit thread page (post + comment tree).
 */
export function parseThreadFromDocument(doc: Document, fallbackPost?: Post): ThreadData {
  const postEl = doc.querySelector('shreddit-post');
  const parsedPost = postEl ? parsePostElement(postEl) : null;
  const post = parsedPost ?? fallbackPost ?? null;
  const { comments, topLevelMoreStubs } = parseCommentsFromDocument(
    doc,
    post?.author,
    post?.permalink,
    post?.id
  );
  return { post, comments, topLevelMoreStubs };
}

export function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}
