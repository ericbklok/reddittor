import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { resolveOfflineMediaUrl } from '../offlineCache';

export interface OfflineImgProps extends JSX.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  preferOffline?: boolean;
}

/**
 * Drop-in <img> that seamlessly serves cached IndexedDB blobs when in Offline Mode
 * (or when the network image fails to load while offline).
 */
export function OfflineImg({ src, preferOffline, onError, ...rest }: OfflineImgProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string>(src);

  useEffect(() => {
    let cancelled = false;
    setResolvedSrc(src);

    const shouldTryCacheFirst =
      Boolean(preferOffline) || (typeof navigator !== 'undefined' && navigator.onLine === false);

    if (shouldTryCacheFirst && src) {
      void resolveOfflineMediaUrl(src).then((cachedUrl) => {
        if (!cancelled && cachedUrl) {
          setResolvedSrc(cachedUrl);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [src, preferOffline]);

  const handleError = (e: JSX.TargetedEvent<HTMLImageElement, Event>) => {
    if (resolvedSrc === src && src) {
      void resolveOfflineMediaUrl(src).then((cachedUrl) => {
        if (cachedUrl) {
          setResolvedSrc(cachedUrl);
        } else if (typeof onError === 'function') {
          onError(e);
        }
      });
      return;
    }
    if (typeof onError === 'function') {
      onError(e);
    }
  };

  return <img {...rest} src={resolvedSrc} onError={handleError} />;
}
