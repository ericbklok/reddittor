/**
 * Coordinates scroll-triggered video autoplay across all feed cards (both native
 * Reddit videos and external video embeds) so:
 *  1. Only ONE feed video autoplays at a time.
 *  2. A currently playing video keeps playing until it has scrolled somewhat out
 *     of view (intersectionRatio < KEEP_PLAYING_RATIO), rather than being cut off
 *     the moment a second video enters the viewport.
 *  3. Once the active video scrolls out of view, the most visible eligible video
 *     (intersectionRatio >= START_PLAYING_RATIO) takes over seamlessly.
 */

export const KEEP_PLAYING_RATIO = 0.3;
export const START_PLAYING_RATIO = 0.55;
export const AUTOPLAY_THRESHOLDS = [0, 0.15, KEEP_PLAYING_RATIO, START_PLAYING_RATIO, 0.75, 1];

export interface AutoplayCandidate {
  id: string;
  ratio: number;
  eligible: boolean;
  play: () => void;
  pause: () => void;
}

export class AutoplayCoordinator {
  private candidates = new Map<string, AutoplayCandidate>();
  private activeId: string | null = null;

  register(candidate: AutoplayCandidate): void {
    this.candidates.set(candidate.id, candidate);
    this.evaluate();
  }

  unregister(id: string): void {
    const wasActive = this.activeId === id;
    this.candidates.delete(id);
    if (wasActive) {
      this.activeId = null;
      this.evaluate();
    }
  }

  updateVisibility(id: string, ratio: number, eligible?: boolean): void {
    const entry = this.candidates.get(id);
    if (!entry) return;
    entry.ratio = ratio;
    if (eligible !== undefined) {
      entry.eligible = eligible;
    }
    this.evaluate();
  }

  setEligible(id: string, eligible: boolean): void {
    const entry = this.candidates.get(id);
    if (!entry) return;
    entry.eligible = eligible;
    if (!eligible && this.activeId === id) {
      this.activeId = null;
    }
    this.evaluate();
  }

  /**
   * Called when the user manually taps Play on a feed video — immediately hands
   * active playback to that video and pauses any other playing feed video.
   */
  claimManualPlay(id: string): void {
    if (this.activeId && this.activeId !== id) {
      const prev = this.candidates.get(this.activeId);
      prev?.pause();
    }
    this.activeId = id;
  }

  /**
   * Called when the user manually pauses the currently active video.
   * Releases active status without immediately starting a different video.
   */
  releaseManualPause(id: string): void {
    const entry = this.candidates.get(id);
    if (entry) {
      entry.eligible = false;
    }
    if (this.activeId === id) {
      this.activeId = null;
    }
  }

  getActiveId(): string | null {
    return this.activeId;
  }

  private evaluate(): void {
    // 1. If the currently active video is still eligible and still sufficiently in view,
    //    keep it playing and do NOT let newly visible videos interrupt it.
    if (this.activeId) {
      const active = this.candidates.get(this.activeId);
      if (active && active.eligible && active.ratio >= KEEP_PLAYING_RATIO) {
        return;
      }
      // Active video scrolled out of view or became ineligible: pause it before switching.
      if (active) {
        active.pause();
      }
      this.activeId = null;
    }

    // 2. Pick the most visible eligible candidate above START_PLAYING_RATIO.
    let best: AutoplayCandidate | null = null;
    for (const candidate of this.candidates.values()) {
      if (!candidate.eligible || candidate.ratio < START_PLAYING_RATIO) continue;
      if (!best || candidate.ratio > best.ratio) {
        best = candidate;
      }
    }

    if (best) {
      this.activeId = best.id;
      best.play();
    }
  }
}

export const feedAutoplayCoordinator = new AutoplayCoordinator();
