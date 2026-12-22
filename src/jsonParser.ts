import { sanitizeRedditHtml } from './sanitize';
import { mediaAssetKey } from './utils/media';
import type { CommentNode, CommentSort, FeedPage, MoreCommentsStub, Post, ThreadData } from './types';

interface RedditJsonThing<T = Record<string, unknown>> {
  kind?: string;
  data?: T;
}

interface RedditJsonListing<T = Record<string, unknown>> {
  kind?: string;
  data?: {
    after?: string | null;
    children?: Array<RedditJsonThing<T>>;
  };
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

interface RedditVideoObj {
  hls_url?: string;
  fallback_url?: string;
  scrubber_media_url?: string;
  is_gif?: boolean;
  width?: number;
  height?: number;
}

function cleanMediaUrl(u?: string): string | undefined {
  if (!u) return undefined;
  const clean = u.replace(/&amp;/g, '&').trim();
  return clean || undefined;
}

function isLikelyIconUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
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

interface MediaMetaEntry {
  status?: string;
  e?: string;
  s?: { u?: string; gif?: string; mp4?: string; x?: number; y?: number };
  p?: Array<{ u?: string; x?: number; y?: number }>;
}

function pickBestGalleryImageUrl(meta?: MediaMetaEntry): string | undefined {
  if (!meta || meta.status === 'failed') return undefined;
  const sx = meta.s?.x ?? 0;
  const sy = meta.s?.y ?? 0;
  // Reject tiny icons/stickers/emojis
  if (sx > 0 && sy > 0 && sx < 200 && sy < 200) return undefined;

  const sourceUrl = cleanMediaUrl(meta.s?.u || meta.s?.gif);
  if (sourceUrl && !isLikelyIconUrl(sourceUrl)) {
    return sourceUrl;
  }

  // Fallback to highest-resolution preview entry
  if (Array.isArray(meta.p) && meta.p.length > 0) {
    const sorted = [...meta.p].sort((a, b) => (b.x ?? 0) * (b.y ?? 0) - (a.x ?? 0) * (a.y ?? 0));
    const best = sorted[0];
    if (best && (!best.x || best.x >= 200 || (best.y ?? 0) >= 200)) {
      const bestUrl = cleanMediaUrl(best.u);
      if (bestUrl && !isLikelyIconUrl(bestUrl)) return bestUrl;
    }
  }
  return undefined;
}

function extractMediaFromJsonPost(raw: Record<string, unknown>): {
  mediaUrls: string[];
  thumbnailUrl?: string;
  videoUrl?: string;
  videoHlsUrl?: string;
  videoPosterUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  isGif?: boolean;
  postType: Post['postType'];
} {
  // Unwrap crosspost parent if the outer post has no media of its own
  const crossposts = raw.crosspost_parent_list as Array<Record<string, unknown>> | undefined;
  const d =
    !raw.is_video && !raw.is_gallery && !raw.preview && Array.isArray(crossposts) && crossposts[0]
      ? crossposts[0]
      : raw;

  const mediaUrls: string[] = [];
  const seen = new Set<string>();
  const addUrl = (u?: string) => {
    const clean = cleanMediaUrl(u);
    if (!clean || isLikelyIconUrl(clean)) return;
    const key = mediaAssetKey(clean);
    if (seen.has(key)) return;
    seen.add(key);
    mediaUrls.push(clean);
  };

  // Gallery posts (preserve exact gallery_data order, full-res source URLs, skip icons/failed)
  const galleryData = d.gallery_data as { items?: Array<{ media_id?: string }> } | undefined;
  const mediaMeta = d.media_metadata as Record<string, MediaMetaEntry> | undefined;
  if (galleryData?.items && mediaMeta) {
    for (const item of galleryData.items) {
      if (!item.media_id) continue;
      addUrl(pickBestGalleryImageUrl(mediaMeta[item.media_id]));
    }
  }

  // Video & animated GIF extraction (prefer HLS .m3u8 for Safari audio + fallback MP4)
  const secureMedia = d.secure_media as { reddit_video?: RedditVideoObj } | undefined;
  const plainMedia = d.media as { reddit_video?: RedditVideoObj } | undefined;
  const preview = d.preview as
    | {
        reddit_video_preview?: RedditVideoObj;
        images?: Array<{
          source?: { url?: string; width?: number; height?: number };
          variants?: {
            mp4?: { source?: { url?: string } };
            gif?: { source?: { url?: string } };
          };
        }>;
      }
    | undefined;

  const redditVideo =
    secureMedia?.reddit_video || plainMedia?.reddit_video || preview?.reddit_video_preview;

  let videoHlsUrl = cleanMediaUrl(redditVideo?.hls_url);
  let videoUrl = cleanMediaUrl(redditVideo?.fallback_url || redditVideo?.scrubber_media_url);
  let isGif = Boolean(redditVideo?.is_gif);

  // Check preview MP4 variant (e.g. .gif posts converted by Reddit to smooth MP4)
  const previewMp4 = cleanMediaUrl(preview?.images?.[0]?.variants?.mp4?.source?.url);
  if (!videoUrl && !videoHlsUrl && previewMp4) {
    videoUrl = previewMp4;
    isGif = true;
  }

  // Direct .mp4 / .gifv / image URL
  const url = asString(d.url_overridden_by_dest) || asString(d.url);
  if (!videoUrl && !videoHlsUrl && url) {
    if (/\.gifv(\?|$)/i.test(url)) {
      videoUrl = url.replace(/\.gifv(\?|$)/i, '.mp4$1');
      isGif = true;
    } else if (/\.mp4(\?|$)/i.test(url)) {
      videoUrl = url;
    }
  }

  if (mediaUrls.length === 0 && !videoUrl && !videoHlsUrl && url && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(url)) {
    addUrl(url);
    if (/\.gif(\?|$)/i.test(url)) isGif = true;
  }

  const previewSource = preview?.images?.[0]?.source;
  const previewUrl = cleanMediaUrl(previewSource?.url);
  const previewWidth = typeof previewSource?.width === 'number' ? previewSource.width : 0;
  const previewHeight = typeof previewSource?.height === 'number' ? previewSource.height : 0;
  const isHighResPreview =
    Boolean(previewUrl) &&
    !isLikelyIconUrl(previewUrl!) &&
    (previewWidth === 0 || (previewWidth >= 320 && previewHeight >= 180));

  // Only promote previewUrl to a full-width hero image if it's genuinely high-res (and not a self-post link logo)
  if (
    mediaUrls.length === 0 &&
    !videoUrl &&
    !videoHlsUrl &&
    !d.is_self &&
    isHighResPreview &&
    previewUrl
  ) {
    addUrl(previewUrl);
  }

  const rawThumb = asString(d.thumbnail);
  const validThumb =
    rawThumb && rawThumb.startsWith('http') && !isLikelyIconUrl(rawThumb)
      ? cleanMediaUrl(rawThumb)
      : undefined;
  const thumbnailUrl = mediaUrls[0] || (isHighResPreview ? previewUrl : undefined) || validThumb;

  const hasVideo = Boolean(videoHlsUrl || videoUrl || d.is_video || d.post_hint === 'hosted:video' || d.post_hint === 'rich:video');
  const videoPosterUrl = hasVideo ? previewUrl || validThumb : undefined;

  const rawVideoW =
    typeof redditVideo?.width === 'number' && redditVideo.width > 0
      ? redditVideo.width
      : previewWidth > 0
      ? previewWidth
      : undefined;
  const rawVideoH =
    typeof redditVideo?.height === 'number' && redditVideo.height > 0
      ? redditVideo.height
      : previewHeight > 0
      ? previewHeight
      : undefined;
  const videoWidth = hasVideo && rawVideoW && rawVideoH ? rawVideoW : undefined;
  const videoHeight = hasVideo && rawVideoW && rawVideoH ? rawVideoH : undefined;

  let postType: Post['postType'] = 'unknown';
  if (d.is_self && !hasVideo && mediaUrls.length === 0) postType = 'text';
  else if (mediaUrls.length > 1 || d.is_gallery) postType = 'gallery';
  else if (hasVideo) postType = 'video';
  else if (mediaUrls.length === 1 || d.post_hint === 'image') postType = 'image';
  else if (url && !url.includes('reddit.com/r/')) postType = 'link';

  return {
    mediaUrls,
    thumbnailUrl,
    videoUrl,
    videoHlsUrl,
    videoPosterUrl,
    videoWidth,
    videoHeight,
    isGif,
    postType,
  };
}

function extractSubredditIcon(d: Record<string, unknown>): string | undefined {
  const srDetail = d.sr_detail as { community_icon?: string; icon_img?: string } | undefined;
  return cleanMediaUrl(srDetail?.community_icon) || cleanMediaUrl(srDetail?.icon_img);
}

export function parseJsonPost(d: Record<string, unknown>): Post | null {
  if (d.promoted || d.is_ad || d.ad_promoted_user_posts) return null;

  const id = asString(d.name) || (asString(d.id) ? `t3_${asString(d.id)}` : '');
  const title = asString(d.title);
  const permalink = asString(d.permalink);
  if (!id || !title || !permalink) return null;

  const subreddit = asString(d.subreddit) || (permalink.match(/^\/r\/([^/]+)/i)?.[1] ?? '');
  const subredditIconUrl = extractSubredditIcon(d);
  const author = asString(d.author) || '[deleted]';
  const contentHref = asString(d.url_overridden_by_dest) || asString(d.url);
  const domain = asString(d.domain);
  const createdUtc = asNumber(d.created_utc);
  const createdTimestamp = createdUtc ? new Date(createdUtc * 1000).toISOString() : undefined;

  const selftextHtml = asString(d.selftext_html);
  const bodyHtml = selftextHtml ? sanitizeRedditHtml(selftextHtml) || undefined : undefined;
  const rawSelftext = asString(d.selftext)?.trim();
  const bodyPreviewText = rawSelftext
    ? rawSelftext.replace(/\s+/g, ' ').slice(0, 280)
    : undefined;
  const {
    mediaUrls,
    thumbnailUrl,
    videoUrl,
    videoHlsUrl,
    videoPosterUrl,
    videoWidth,
    videoHeight,
    isGif,
    postType,
  } = extractMediaFromJsonPost(d);

  return {
    id,
    title,
    author,
    subreddit,
    subredditIconUrl,
    permalink,
    contentHref,
    domain,
    score: asNumber(d.score) ?? asNumber(d.ups),
    commentCount: asNumber(d.num_comments),
    createdTimestamp,
    postType,
    bodyHtml,
    bodyPreviewText,
    thumbnailUrl,
    mediaUrls,
    videoUrl,
    videoHlsUrl,
    videoPosterUrl,
    videoWidth,
    videoHeight,
    isGif,
    flair: asString(d.link_flair_text),
    isStickied: Boolean(d.stickied),
    isNsfw: Boolean(d.over_18),
    isSpoiler: Boolean(d.spoiler),
  };
}

export function parseJsonFeedListing(
  json: unknown,
  buildNextUrl: (after: string) => string
): FeedPage | null {
  const listing = json as RedditJsonListing | null;
  if (!listing || listing.kind !== 'Listing' || !Array.isArray(listing.data?.children)) {
    return null;
  }

  const posts: Post[] = [];
  const seen = new Set<string>();
  for (const child of listing.data!.children!) {
    if (child.kind !== 't3' || !child.data) continue;
    const post = parseJsonPost(child.data);
    if (post && !seen.has(post.id)) {
      seen.add(post.id);
      posts.push(post);
    }
  }

  const after = asString(listing.data?.after);
  return {
    posts,
    nextPageUrl: after ? buildNextUrl(after) : null,
  };
}

function parseJsonCommentNode(
  d: Record<string, unknown>,
  depth: number,
  opAuthor?: string,
  linkId?: string,
  sort?: CommentSort,
  postPermalink?: string
): CommentNode | null {
  const id = asString(d.name) || (asString(d.id) ? `t1_${asString(d.id)}` : '');
  if (!id) return null;

  const author = asString(d.author) || '[deleted]';
  const rawBodyText = asString(d.body) || '';
  const isDeleted =
    author === '[deleted]' || rawBodyText === '[deleted]' || rawBodyText === '[removed]';
  const rawHtml = asString(d.body_html);
  let bodyHtml = rawHtml
    ? sanitizeRedditHtml(rawHtml)
    : rawBodyText
    ? `<p>${rawBodyText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`
    : '<p><em>[deleted]</em></p>';

  // Attach inline comment images/GIFs from Reddit's comment media_metadata
  const commentMediaMeta = d.media_metadata as Record<string, MediaMetaEntry> | undefined;
  if (commentMediaMeta && typeof commentMediaMeta === 'object') {
    const extraImgs: string[] = [];
    for (const entry of Object.values(commentMediaMeta)) {
      const imgUrl = pickBestGalleryImageUrl(entry);
      if (imgUrl && !bodyHtml.includes(imgUrl)) {
        const safeAttr = imgUrl.replace(/"/g, '&quot;');
        extraImgs.push(`<img class="rd-inline-img" src="${safeAttr}" loading="lazy" alt="Comment image" />`);
      }
    }
    if (extraImgs.length > 0) {
      bodyHtml = `${bodyHtml}<div class="rd-inline-img-list">${extraImgs.join('')}</div>`;
    }
  }

  const createdUtc = asNumber(d.created_utc);
  const createdTimestamp = createdUtc ? new Date(createdUtc * 1000).toISOString() : undefined;
  const isOP =
    Boolean(d.is_submitter) ||
    (Boolean(opAuthor) && opAuthor !== '[deleted]' && author.toLowerCase() === opAuthor!.toLowerCase());

  const repliesObj = d.replies as RedditJsonListing | string | undefined;
  const replyChildren =
    repliesObj && typeof repliesObj === 'object' ? repliesObj.data?.children : undefined;
  const nested = parseJsonCommentListing(replyChildren, depth + 1, opAuthor, linkId, sort, postPermalink);

  return {
    id,
    parentId: asString(d.parent_id),
    author,
    score: asNumber(d.score) ?? asNumber(d.ups),
    createdTimestamp,
    permalink: asString(d.permalink),
    depth,
    bodyHtml,
    bodyText: rawBodyText,
    isOP,
    isDeleted,
    isStickied: Boolean(d.stickied),
    children: nested.comments,
    moreStubs: nested.moreStubs,
  };
}

function parseJsonMoreStub(
  d: Record<string, unknown>,
  depth: number,
  linkId?: string,
  sort?: CommentSort,
  postPermalink?: string
): MoreCommentsStub | null {
  const rawChildren = d.children;
  const childrenIds = Array.isArray(rawChildren)
    ? rawChildren.filter((x): x is string => typeof x === 'string' && x.length > 0)
    : [];
  const rawParent = asString(d.parent_id);
  const parentId = rawParent && rawParent.startsWith('t1_') ? rawParent : undefined;

  // "Continue this thread" stub at deep nesting has childrenIds=[] and parentId="t1_..."
  if (childrenIds.length === 0) {
    if (!parentId || !postPermalink) return null;
    const stubId = asString(d.name) || `continue_${parentId}_${depth}`;
    return {
      id: stubId,
      src: '/api/morechildren.json',
      label: 'Continue this thread →',
      depth,
      parentId,
      linkId,
      postPermalink,
      childrenIds: [],
      sort,
    };
  }

  if (!linkId && !postPermalink) return null;

  const count = asNumber(d.count) ?? childrenIds.length;
  const displayCount = Math.max(count, childrenIds.length);
  const stubId = asString(d.name) || asString(d.id) || `more_${depth}_${childrenIds[0]}`;

  return {
    id: stubId,
    src: '/api/morechildren.json',
    label: `Load ${displayCount} more ${displayCount === 1 ? 'comment' : 'comments'}`,
    depth,
    parentId,
    linkId,
    postPermalink,
    childrenIds,
    sort,
  };
}

function parseJsonCommentListing(
  children: Array<RedditJsonThing> | undefined,
  depth: number,
  opAuthor?: string,
  linkId?: string,
  sort?: CommentSort,
  postPermalink?: string
): { comments: CommentNode[]; moreStubs: MoreCommentsStub[] } {
  if (!Array.isArray(children)) return { comments: [], moreStubs: [] };
  const comments: CommentNode[] = [];
  const moreStubs: MoreCommentsStub[] = [];

  for (const thing of children) {
    if (!thing.data) continue;
    if (thing.kind === 't1') {
      const node = parseJsonCommentNode(thing.data, depth, opAuthor, linkId, sort, postPermalink);
      if (node) comments.push(node);
    } else if (thing.kind === 'more') {
      const stub = parseJsonMoreStub(thing.data, depth, linkId, sort, postPermalink);
      if (stub) moreStubs.push(stub);
    }
  }

  return { comments, moreStubs };
}

export function parseMoreChildrenJson(
  json: unknown,
  baseDepth: number,
  opAuthor?: string,
  linkId?: string,
  sort?: CommentSort,
  postPermalink?: string
): { comments: CommentNode[]; moreStubs: MoreCommentsStub[] } {
  const wrapper = json as {
    json?: { data?: { things?: RedditJsonThing[] } };
    data?: { things?: RedditJsonThing[] };
  } | null;
  const things = wrapper?.json?.data?.things ?? wrapper?.data?.things;
  if (!Array.isArray(things) || things.length === 0) {
    return { comments: [], moreStubs: [] };
  }

  const byId = new Map<string, CommentNode>();
  const orderedNodes: CommentNode[] = [];
  const rawStubs: MoreCommentsStub[] = [];

  for (const thing of things) {
    if (!thing.data) continue;
    if (thing.kind === 't1') {
      const rawDepth = asNumber(thing.data.depth);
      const depth = rawDepth !== null ? rawDepth : baseDepth;
      const node = parseJsonCommentNode(thing.data, depth, opAuthor, linkId, sort, postPermalink);
      if (node && !byId.has(node.id)) {
        byId.set(node.id, node);
        orderedNodes.push(node);
      }
    } else if (thing.kind === 'more') {
      const rawDepth = asNumber(thing.data.depth);
      const depth = rawDepth !== null ? rawDepth : baseDepth;
      const stub = parseJsonMoreStub(thing.data, depth, linkId, sort, postPermalink);
      if (stub) rawStubs.push(stub);
    }
  }

  const roots: CommentNode[] = [];
  for (const node of orderedNodes) {
    if (node.parentId && byId.has(node.parentId)) {
      const parent = byId.get(node.parentId)!;
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const unattachedStubs: MoreCommentsStub[] = [];
  for (const stub of rawStubs) {
    if (stub.parentId && byId.has(stub.parentId)) {
      byId.get(stub.parentId)!.moreStubs.push(stub);
    } else {
      unattachedStubs.push(stub);
    }
  }

  return { comments: roots, moreStubs: unattachedStubs };
}

export function parseJsonThreadResponse(
  json: unknown,
  fallbackPost?: Post,
  sort: CommentSort = 'best'
): ThreadData | null {
  if (!Array.isArray(json) || json.length < 2) return null;
  const postListing = json[0] as RedditJsonListing | undefined;
  const commentsListing = json[1] as RedditJsonListing | undefined;

  const firstPostData = postListing?.data?.children?.[0]?.data;
  const post = (firstPostData ? parseJsonPost(firstPostData) : null) ?? fallbackPost ?? null;
  const linkId = post?.id;
  const postPermalink = post?.permalink;
  const parsed = parseJsonCommentListing(
    commentsListing?.data?.children,
    0,
    post?.author,
    linkId,
    sort,
    postPermalink
  );

  return {
    post,
    comments: parsed.comments,
    topLevelMoreStubs: parsed.moreStubs,
  };
}
