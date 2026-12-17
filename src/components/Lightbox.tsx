import { useEffect, useRef, useState } from 'preact/hooks';
import { OfflineImg } from './OfflineImg';

export interface LightboxProps {
  images: string[];
  initialIndex?: number;
  title?: string;
  offlineMode?: boolean;
  onClose: () => void;
}

export function Lightbox({ images, initialIndex = 0, title, offlineMode = false, onClose }: LightboxProps) {
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, images.length - 1)));
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setIndex((i) => Math.min(images.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, onClose]);

  if (images.length === 0) return null;
  const currentUrl = images[index] ?? images[0];

  const handleTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dy) > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      // Swipe up or down to dismiss (Apollo-style)
      onClose();
      return;
    }
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0 && index < images.length - 1) setIndex(index + 1);
      else if (dx > 0 && index > 0) setIndex(index - 1);
    }
  };

  return (
    <div
      class="rd-lightbox"
      role="dialog"
      aria-label="Image Viewer"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div class="rd-lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <span class="rd-lightbox-title">
          {images.length > 1 ? `${index + 1} / ${images.length}` : ''}
          {title ? (images.length > 1 ? ` · ${title}` : title) : ''}
        </span>
        <div style="display: flex; gap: 8px; flex-shrink: 0;">
          <a
            class="rd-btn sm"
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open ↗
          </a>
          <button type="button" class="rd-btn sm primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>

      <div class="rd-lightbox-stage" onClick={(e) => e.stopPropagation()}>
        {images.length > 1 && index > 0 && (
          <button
            type="button"
            class="rd-lightbox-nav prev"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            aria-label="Previous image"
          >
            ‹
          </button>
        )}

        <OfflineImg class="rd-lightbox-img" src={currentUrl} preferOffline={offlineMode} alt="" />

        {images.length > 1 && index < images.length - 1 && (
          <button
            type="button"
            class="rd-lightbox-nav next"
            onClick={() => setIndex((i) => Math.min(images.length - 1, i + 1))}
            aria-label="Next image"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}
