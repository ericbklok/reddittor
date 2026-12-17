import { useRef } from 'preact/hooks';

const MOVE_THRESHOLD_PX = 8;
const MAX_TAP_DURATION_MS = 450;

/**
 * Returns touch + click handlers that only fire `onCleanTap` for an intentional,
 * stationary tap (movement <= 8px, no scroll change in the nearest `.rd-scroll`
 * container, and not a long-press). Prevents accidental image/video opens while
 * scrolling or swiping on iOS/iPadOS Safari.
 */
export function useTapGuard(onCleanTap: (e: MouseEvent) => void) {
  const stateRef = useRef<{
    x: number;
    y: number;
    t: number;
    scrollTop: number;
    scrollLeft: number;
    moved: boolean;
  } | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    const target = e.currentTarget as HTMLElement | null;
    const scrollContainer = target?.closest('.rd-scroll') as HTMLElement | null;
    const carouselTrack = target?.closest('.rd-carousel-track') as HTMLElement | null;
    stateRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      t: Date.now(),
      scrollTop: scrollContainer?.scrollTop ?? 0,
      scrollLeft: carouselTrack?.scrollLeft ?? 0,
      moved: false,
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
      if (st.moved) {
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
