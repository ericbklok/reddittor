import { useRef, useState } from 'preact/hooks';
import { useDoubleTapGuard } from '../utils/touch';
import { OfflineImg } from './OfflineImg';

export interface GalleryCarouselProps {
  images: string[];
  title: string;
  inThread?: boolean;
  offlineMode?: boolean;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
}

export function GalleryCarousel({
  images,
  title,
  inThread = false,
  offlineMode = false,
  onOpenLightbox,
}: GalleryCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [rejectedUrls, setRejectedUrls] = useState<Set<string>>(() => new Set());
  const tappedIndexRef = useRef(0);

  const visibleImages = images.filter((u) => !rejectedUrls.has(u));

  const imgDoubleTap = useDoubleTapGuard(() => {
    onOpenLightbox(visibleImages, Math.min(tappedIndexRef.current, Math.max(0, visibleImages.length - 1)), title);
  });

  if (visibleImages.length === 0) return null;
  const safeIndex = Math.max(0, Math.min(visibleImages.length - 1, index));

  const rejectImage = (url: string) => {
    setRejectedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(visibleImages.length - 1, nextIdx));
    if (clamped !== index) setIndex(clamped);
  };

  const scrollToIndex = (targetIdx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(visibleImages.length - 1, targetIdx));
    setIndex(clamped);
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div
      class={`rd-carousel${inThread ? ' in-thread' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="rd-carousel-track" ref={trackRef} onScroll={handleScroll}>
        {visibleImages.map((url, idx) => (
          <div key={`${url}-${idx}`} class="rd-carousel-slide">
            <OfflineImg
              class="rd-carousel-img"
              src={url}
              preferOffline={offlineMode}
              alt=""
              loading={idx <= 1 ? 'eager' : 'lazy'}
              onLoad={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (img.naturalWidth > 0 && img.naturalHeight > 0 && img.naturalWidth < 200 && img.naturalHeight < 200) {
                  rejectImage(url);
                }
              }}
              onError={() => rejectImage(url)}
              onTouchStart={(e) => {
                tappedIndexRef.current = idx;
                imgDoubleTap.onTouchStart(e);
              }}
              onTouchMove={imgDoubleTap.onTouchMove}
              onClick={(e) => {
                tappedIndexRef.current = idx;
                imgDoubleTap.onClick(e);
              }}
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
                scrollToIndex(safeIndex - 1);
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
                scrollToIndex(safeIndex + 1);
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
