import { describe, expect, it, vi } from 'vitest';
import { AutoplayCoordinator } from '../src/utils/autoplayCoordinator';

describe('AutoplayCoordinator', () => {
  it('keeps the active video playing when a second video enters view until the first scrolls out of view', () => {
    const coord = new AutoplayCoordinator();
    const playA = vi.fn();
    const pauseA = vi.fn();
    const playB = vi.fn();
    const pauseB = vi.fn();

    coord.register({ id: 'a', ratio: 0.9, eligible: true, play: playA, pause: pauseA });
    expect(coord.getActiveId()).toBe('a');
    expect(playA).toHaveBeenCalledTimes(1);

    // Video B scrolls fully into view while Video A is still mostly visible (0.50 >= 0.30)
    coord.register({ id: 'b', ratio: 0.95, eligible: true, play: playB, pause: pauseB });
    coord.updateVisibility('a', 0.5);
    expect(coord.getActiveId()).toBe('a');
    expect(pauseA).not.toHaveBeenCalled();
    expect(playB).not.toHaveBeenCalled();

    // Video A scrolls somewhat out of view (0.20 < 0.30) -> pause A and start B
    coord.updateVisibility('a', 0.2);
    expect(pauseA).toHaveBeenCalledTimes(1);
    expect(coord.getActiveId()).toBe('b');
    expect(playB).toHaveBeenCalledTimes(1);
  });

  it('pauses the active video when it scrolls out of view and no other video is ready', () => {
    const coord = new AutoplayCoordinator();
    const playA = vi.fn();
    const pauseA = vi.fn();
    const playB = vi.fn();

    coord.register({ id: 'a', ratio: 0.8, eligible: true, play: playA, pause: pauseA });
    coord.register({ id: 'b', ratio: 0.3, eligible: true, play: playB, pause: vi.fn() });

    coord.updateVisibility('a', 0.1);
    expect(pauseA).toHaveBeenCalledTimes(1);
    expect(playB).not.toHaveBeenCalled();
    expect(coord.getActiveId()).toBeNull();
  });

  it('lets a manual play tap immediately switch playback to the tapped video', () => {
    const coord = new AutoplayCoordinator();
    const pauseA = vi.fn();
    coord.register({ id: 'a', ratio: 0.85, eligible: true, play: vi.fn(), pause: pauseA });
    coord.register({ id: 'b', ratio: 0.7, eligible: true, play: vi.fn(), pause: vi.fn() });

    coord.claimManualPlay('b');
    expect(pauseA).toHaveBeenCalledTimes(1);
    expect(coord.getActiveId()).toBe('b');
  });
});
