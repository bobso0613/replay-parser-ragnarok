import { useEffect, useState } from 'react';

/** Media query mirroring Tailwind's `md` breakpoint — matches viewports narrower than 768px. */
export const MOBILE_MEDIA_QUERY = '(max-width: 767px)';

const getMatches = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MOBILE_MEDIA_QUERY).matches;

/**
 * Tracks whether the viewport is mobile-sized (below Tailwind's `md` breakpoint, 768px).
 *
 * Subscribes to {@link MOBILE_MEDIA_QUERY} via `matchMedia` and re-renders when the
 * viewport crosses the breakpoint. Returns `false` in environments without
 * `matchMedia` support (e.g., jsdom tests without a stub).
 *
 * @returns `true` when the viewport is narrower than 768px.
 */
export const useIsMobile = (): boolean => {
  const [isMobile, setIsMobile] = useState(getMatches);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQueryList = window.matchMedia(MOBILE_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);

    setIsMobile(mediaQueryList.matches);
    mediaQueryList.addEventListener('change', handleChange);

    return () => {
      mediaQueryList.removeEventListener('change', handleChange);
    };
  }, []);

  return isMobile;
};

export default useIsMobile;
