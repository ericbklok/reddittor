export interface VideoPlaybackSnapshot {
  time: number;
  wasPlaying: boolean;
  updatedAt: number;
}

const MAX_SNAPSHOTS = 60;
const playbackSnapshots = new Map<string, VideoPlaybackSnapshot>();
const feedVideos = new Map<string, HTMLVideoElement>();
const threadVideos = new Map<string, HTMLVideoElement>();

export function registerFeedVideo(postId: string, el: HTMLVideoElement): void {
  feedVideos.set(postId, el);
}

export function unregisterFeedVideo(postId: string, el: HTMLVideoElement): void {
  if (feedVideos.get(postId) === el) {
    feedVideos.delete(postId);
  }
}

export function registerThreadVideo(postId: string, el: HTMLVideoElement): void {
  threadVideos.set(postId, el);
}

export function unregisterThreadVideo(postId: string, el: HTMLVideoElement): void {
  if (threadVideos.get(postId) === el) {
    threadVideos.delete(postId);
  }
}

export function hasActiveThreadVideo(postId: string): boolean {
  return threadVideos.has(postId);
}

export function isThreadVideoPlaying(postId: string): boolean {
  const el = threadVideos.get(postId);
  return Boolean(el && !el.paused && !el.ended);
}

export function hasLiveFeedVideo(postId: string): boolean {
  const el = feedVideos.get(postId);
  return Boolean(el && el.isConnected);
}

export function saveVideoProgress(postId: string, time: number, wasPlaying: boolean): void {
  if (!Number.isFinite(time) || time < 0) return;
  if (playbackSnapshots.size >= MAX_SNAPSHOTS && !playbackSnapshots.has(postId)) {
    const oldest = playbackSnapshots.keys().next().value;
    if (oldest) playbackSnapshots.delete(oldest);
  }
  playbackSnapshots.set(postId, {
    time,
    wasPlaying,
    updatedAt: Date.now(),
  });
}

/**
 * Called when ThreadView mounts a video for `postId`:
 * captures the live feed video's exact timestamp & playing state, pauses the feed video
 * (preventing duplicate audio/decoding), and returns the snapshot to seamlessly resume from.
 */
export function handoffFeedToThread(postId: string): VideoPlaybackSnapshot | null {
  const feedEl = feedVideos.get(postId);
  if (feedEl) {
    const liveTime = Number.isFinite(feedEl.currentTime) ? feedEl.currentTime : 0;
    const wasPlaying = !feedEl.paused && !feedEl.ended;
    if (liveTime > 0 || wasPlaying) {
      saveVideoProgress(postId, liveTime, wasPlaying);
    }
    if (!feedEl.paused) {
      try {
        feedEl.pause();
      } catch {
        // ignore
      }
    }
    return {
      time: liveTime,
      wasPlaying,
      updatedAt: Date.now(),
    };
  }
  return playbackSnapshots.get(postId) ?? null;
}

/**
 * Called when ThreadView unmounts a video for `postId`:
 * saves its timestamp and syncs the still-mounted feed video to that position.
 */
export function handoffThreadToFeed(postId: string, time: number, wasPlaying: boolean): void {
  saveVideoProgress(postId, time, wasPlaying);
  const feedEl = feedVideos.get(postId);
  if (!feedEl || !Number.isFinite(time) || time <= 0) return;
  try {
    if (feedEl.readyState >= 1) {
      feedEl.currentTime = time;
    }
  } catch {
    // ignore if media not ready
  }
}

export function getSavedVideoProgress(postId: string): VideoPlaybackSnapshot | null {
  return playbackSnapshots.get(postId) ?? null;
}
