import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dedupeMediaUrls } from '../utils/media';
import { useDoubleTapGuard } from '../utils/touch';
import { OfflineImg } from './OfflineImg';

export interface GalleryCarouselProps {
  images: string[];
  title: string;
  inThread?: boolean;
  offlineMode?: boolean;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
}

interface SwipeState {
  startX: number;
  startY: number;
  startTime: number;
  locked: 'h' | 'v' | null;
}

export function GalleryCarousel({
  images,
  title,
  inThread = false,
  offlineMode = false,
  onOpenLightbox,
}: GalleryCarouselProps) {
  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [rejectedUrls, setRejectedUrls] = useState<Set<string>>(() => new Set());
  const tappedIndexRef = useRef(0);
  const swipeRef = useRef<SwipeState | null>(null);
  const suppressClickUntilRef = useRef(0);

  const uniqueImages = useMemo(() => dedupeMediaUrls(images), [images]);
  const visibleImages = uniqueImages.filter((u) => !rejectedUrls.has(u));
  const safeIndex = visibleImages.length > 0 ? Math.max(0, Math.min(visibleImages.length - 1, index)) : 0;

  // Preload the next 2 slides so swiping feels instantaneous
  useEffect(() => {
    if (offlineMode || visibleImages.length <= 1) return;
    for (let offset = 1; offset <= 2; offset++) {
      const nextUrl = visibleImages[safeIndex + offset];
      if (nextUrl) {
        const img = new Image();
        img.decoding = 'async';
        img.src = nextUrl;
      }
    }
  }, [safeIndex, visibleImages.length, offlineMode]);

  const imgDoubleTap = useDoubleTapGuard(() => {
    if (Date.now() < suppressClickUntilRef.current) return;
    onOpenLightbox(visibleImages, Math.min(tappedIndexRef.current, Math.max(0, visibleImages.length - 1)), title);
  });

  if (visibleImages.length === 0) return null;

  const rejectImage = (url: string) => {
    setRejectedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const goToIndex = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(visibleImages.length - 1, targetIdx));
    setIndex(clamped);
    setDragX(0);
    setIsDragging(false);
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (visibleImages.length <= 1 || e.touches.length !== 1) {
      swipeRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      locked: null,
    };
  };

  const handleTouchMove = (e: TouchEvent) => {
    const s = swipeRef.current;
    if (!s || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - s.startX;
    const dy = t.clientY - s.startY;

    if (!s.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        // Vertical scroll takes priority immediately so feed/thread scrolling never stalls
        s.locked = 'v';
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        s.locked = 'h';
        setIsDragging(true);
      }
    }

    if (s.locked === 'h') {
      e.stopPropagation();
      const atStart = safeIndex === 0 && dx > 0;
      const atEnd = safeIndex === visibleImages.length - 1 && dx < 0;
      setDragX(atStart || atEnd ? dx * 0.3 : dx);
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    const s = swipeRef.current;
    swipeRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if (!s || s.locked !== 'h') return;
    suppressClickUntilRef.current = Date.now() + 350;

    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - s.startX;
    const elapsed = Math.max(1, Date.now() - s.startTime);
    const velocity = Math.abs(dx) / elapsed; // px/ms

    if (Math.abs(dx) >= 40 || (Math.abs(dx) >= 18 && velocity > 0.35)) {
      if (dx < 0 && safeIndex < visibleImages.length - 1) {
        setIndex(safeIndex + 1);
      } else if (dx > 0 && safeIndex > 0) {
        setIndex(safeIndex - 1);
      }
    }
  };

  const handleTouchCancel = () => {
    swipeRef.current = null;
    setIsDragging(false);
    setDragX(0);
  };

  return (
    <div
      class={`rd-carousel${inThread ? ' in-thread' : ''}`}
      onClick={(e) => {
        if (inThread || Date.now() < suppressClickUntilRef.current) {
          e.stopPropagation();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      <div
        class={`rd-carousel-track${isDragging ? ' dragging' : ''}`}
        style={`transform: translate3d(calc(${-safeIndex * 100}% + ${dragX}px), 0, 0);`}
      >
        {visibleImages.map((url, idx) => (
          <div key={`${url}-${idx}`} class="rd-carousel-slide">
            <OfflineImg
              class="rd-carousel-img"
              src={url}
              preferOffline={offlineMode}
              alt=""
              draggable={false}
              loading={idx <= 1 ? 'eager' : 'lazy'}
              onLoad={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (img.naturalWidth > 0 && img.naturalHeight > 0 && img.naturalWidth < 200 && img.naturalHeight < 200) {
                  rejectImage(url);
                }
              }}
              onError={() => rejectImage(url)}
              onTouchStart={
                inThread
                  ? (e) => {
                      tappedIndexRef.current = idx;
                      imgDoubleTap.onTouchStart(e);
                    }
                  : undefined
              }
              onTouchMove={inThread ? imgDoubleTap.onTouchMove : undefined}
              onClick={
                inThread
                  ? (e) => {
                      if (Date.now() < suppressClickUntilRef.current) {
                        e.stopPropagation();
                        return;
                      }
                      tappedIndexRef.current = idx;
                      imgDoubleTap.onClick(e);
                    }
                  : undefined
              }
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        class="rd-media-expand-btn"
        aria-label="View photo fullscreen"
        title="View photo fullscreen"
        onClick={(e) => {
          e.stopPropagation();
          onOpenLightbox(visibleImages, safeIndex, title);
        }}
      >
        ⤢
      </button>

      {visibleImages.length > 1 && (
        <>
          <span class="rd-media-pill" style="pointer-events: none;">
            {safeIndex + 1} / {visibleImages.length}
          </span>

          {safeIndex > 0 && (
            <button
              type="button"
              class="rd-carousel-nav prev"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                goToIndex(safeIndex - 1);
              }}
            >
              ‹
            </button>
          )}

          {safeIndex < visibleImages.length - 1 && (
            <button
              type="button"
              class="rd-carousel-nav next"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                goToIndex(safeIndex + 1);
              }}
            >
              ›
            </button>
          )}

          {visibleImages.length <= 10 && (
            <div class="rd-carousel-dots" aria-hidden="true">
              {visibleImages.map((_, dotIdx) => (
                <span key={dotIdx} class={`rd-carousel-dot${dotIdx === safeIndex ? ' active' : ''}`} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
