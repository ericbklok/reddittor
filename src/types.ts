export type FeedSort =
  | 'best'
  | 'hot'
  | 'new'
  | 'top_day'
  | 'top_week'
  | 'top_month'
  | 'top_year'
  | 'top_all'
  | 'rising';

export type CommentSort = 'best' | 'top' | 'new' | 'qa' | 'controversial';

export type ThemeMode =
  | 'auto'
  | 'dark'
  | 'light'
  | 'amoled'
  | 'polished3d'
  | 'cartoon'
  | 'synthwave'
  | 'paper'
  | 'ocean3d';

export type DensityMode = 'comfortable' | 'compact';

export type MotionMode = 'smooth' | 'bouncy' | 'off';

export interface Post {
  id: string; // e.g. "t3_abc123"
  title: string;
  author: string;
  subreddit: string; // without "r/" prefix, e.g. "technology"
  subredditIconUrl?: string;
  permalink: string; // e.g. "/r/technology/comments/abc123/slug/"
  contentHref?: string; // external link or direct media URL
  domain?: string;
  score: number | null;
  commentCount: number | null;
  createdTimestamp?: string;
  postType: 'text' | 'image' | 'gallery' | 'video' | 'link' | 'unknown';
  bodyHtml?: string;
  bodyPreviewText?: string;
  thumbnailUrl?: string;
  mediaUrls: string[];
  videoUrl?: string;
  videoHlsUrl?: string;
  videoPosterUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  isGif?: boolean;
  flair?: string;
  isStickied: boolean;
  isNsfw: boolean;
  isSpoiler: boolean;
}

export interface MoreCommentsStub {
  id: string;
  src: string; // e.g. "/svc/shreddit/more-comments/..." or "/api/morechildren.json"
  label: string;
  depth: number;
  parentId?: string;
  linkId?: string;
  postPermalink?: string;
  childrenIds?: string[];
  sort?: CommentSort;
  cursor?: string;
  method?: 'GET' | 'POST';
}

export interface CommentNode {
  id: string; // e.g. "t1_xyz789"
  parentId?: string;
  author: string;
  score: number | null;
  createdTimestamp?: string;
  permalink?: string;
  depth: number;
  bodyHtml: string;
  bodyText: string;
  isOP: boolean;
  isDeleted: boolean;
  isStickied: boolean;
  children: CommentNode[];
  moreStubs: MoreCommentsStub[];
  /** Used in filtered views (like OP-only) to indicate a non-OP ancestor shown for context */
  isContextOnly?: boolean;
}

export interface FeedPage {
  posts: Post[];
  nextPageUrl: string | null;
  diagnostic?: string;
}

export interface ThreadData {
  post: Post | null;
  comments: CommentNode[];
  topLevelMoreStubs: MoreCommentsStub[];
}

export interface ScrollBookmark {
  scrollTop: number;
  topPostId?: string;
  savedAt: number;
}

export interface UserPreferences {
  followedSubreddits: string[];
  theme: ThemeMode;
  density: DensityMode;
  imageMaxHeight: number;
  muteAll: boolean;
  autoPlayVideos: boolean;
  showVideoTimeline: boolean;
  hideAutoMod: boolean;
  hideNsfw: boolean;
  offlineMode: boolean;
  offlineCacheMaxMB: number;
  splitPaneWidthPct: number;
  mobileSplitHeightPct: number;
  motion: MotionMode;
}
