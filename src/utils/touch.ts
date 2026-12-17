import { useRef } from 'preact/hooks';

const MOVE_THRESHOLD_PX = 8;
const MAX_TAP_DURATION_MS = 400;
const SCROLL_COOLDOWN_MS = 350;
const DOUBLE_TAP_WINDOW_MS = 320;

let lastScrollTimestamp = 0;

/**
 * Call from `.rd-scroll` `onScroll` handlers so tap guards know when
 * momentum scrolling was recently active.
 */
export function notifyScrollActivity(): void {
  lastScrollTimestamp = Date.now();
}

/**
 * Returns touch + click handlers that only fire `onCleanTap` for an intentional,
 * stationary tap when the page was NOT recently scrolling (prevents iOS momentum
 * scroll-stop taps from triggering actions).
 */
export function useTapGuard(onCleanTap: (e: MouseEvent) => void) {
  const stateRef = useRef<{
    x: number;
    y: number;
    t: number;
    scrollTop: number;
    scrollLeft: number;
    windowY: number;
    moved: boolean;
    wasScrolling: boolean;
  } | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    const target = e.currentTarget as HTMLElement | null;
    const scrollContainer = target?.closest('.rd-scroll') as HTMLElement | null;
    const carouselTrack = target?.closest('.rd-carousel-track') as HTMLElement | null;
    const now = Date.now();
    stateRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      t: now,
      scrollTop: scrollContainer?.scrollTop ?? 0,
      scrollLeft: carouselTrack?.scrollLeft ?? 0,
      windowY: window.scrollY,
      moved: false,
      wasScrolling: now - lastScrollTimestamp < SCROLL_COOLDOWN_MS,
    };
  };

  const onTouchMove = (e: TouchEvent) => {
    const st = stateRef.current;
    const touch = e.touches[0];
    if (!st || !touch) return;
    if (
      Math.abs(touch.clientX - st.x) > MOVE_THRESHOLD_PX ||
      Math.abs(touch.clientY - st.y) > MOVE_THRESHOLD_PX
    ) {
      st.moved = true;
    }
  };

  const onClick = (e: MouseEvent) => {
    const st = stateRef.current;
    stateRef.current = null;

    if (st) {
      if (st.moved || st.wasScrolling || Date.now() - lastScrollTimestamp < SCROLL_COOLDOWN_MS) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (Date.now() - st.t > MAX_TAP_DURATION_MS) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = e.currentTarget as HTMLElement | null;
      const scrollContainer = target?.closest('.rd-scroll') as HTMLElement | null;
      const carouselTrack = target?.closest('.rd-carousel-track') as HTMLElement | null;
      if (
        Math.abs(window.scrollY - st.windowY) > 4 ||
        (scrollContainer && Math.abs(scrollContainer.scrollTop - st.scrollTop) > 4) ||
        (carouselTrack && Math.abs(carouselTrack.scrollLeft - st.scrollLeft) > 4)
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    onCleanTap(e);
  };

  return { onTouchStart, onTouchMove, onClick };
}

/**
 * Requires an intentional double-tap on touch devices (while still preventing
 * accidental single-tap opens during scrolling).
 */
export function useDoubleTapGuard(onDoubleTap: (e: MouseEvent) => void) {
  const lastTapRef = useRef<number>(0);
  return useTapGuard((e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapRef.current <= DOUBLE_TAP_WINDOW_MS) {
      lastTapRef.current = 0;
      onDoubleTap(e);
    } else {
      lastTapRef.current = now;
    }
  });
}
