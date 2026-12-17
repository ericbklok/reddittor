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
  const tappedIndexRef = useRef(0);

  const imgDoubleTap = useDoubleTapGuard(() => {
    onOpenLightbox(images, tappedIndexRef.current, title);
  });

  if (images.length === 0) return null;

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(images.length - 1, nextIdx));
    if (clamped !== index) setIndex(clamped);
  };

  const scrollToIndex = (targetIdx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(images.length - 1, targetIdx));
    setIndex(clamped);
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div
      class={`rd-carousel${inThread ? ' in-thread' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="rd-carousel-track" ref={trackRef} onScroll={handleScroll}>
        {images.map((url, idx) => (
          <div key={`${url}-${idx}`} class="rd-carousel-slide">
            <OfflineImg
              class={inThread ? 'rd-thread-carousel-img' : 'rd-card-img'}
              src={url}
              preferOffline={offlineMode}
              alt=""
              loading={idx <= 1 ? 'eager' : 'lazy'}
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
          onOpenLightbox(images, index, title);
        }}
      >
        ⤢
      </button>

      {images.length > 1 && (
        <>
          <span class="rd-media-pill" style="pointer-events: none;">
            {index + 1} / {images.length}
          </span>

          {index > 0 && (
            <button
              type="button"
              class="rd-carousel-nav prev"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                scrollToIndex(index - 1);
              }}
            >
              ‹
            </button>
          )}

          {index < images.length - 1 && (
            <button
              type="button"
              class="rd-carousel-nav next"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                scrollToIndex(index + 1);
              }}
            >
              ›
            </button>
          )}

          {images.length <= 10 && (
            <div class="rd-carousel-dots" aria-hidden="true">
              {images.map((_, dotIdx) => (
                <span key={dotIdx} class={`rd-carousel-dot${dotIdx === index ? ' active' : ''}`} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
