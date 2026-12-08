import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOBILE_MEDIA_QUERY, useIsMobile } from './useIsMobile';

type ChangeListener = (event: MediaQueryListEvent) => void;

const stubMatchMedia = (matches: boolean) => {
  const listeners: ChangeListener[] = [];
  const mediaQueryList = {
    matches,
    media: MOBILE_MEDIA_QUERY,
    addEventListener: (_type: string, listener: ChangeListener) => {
      listeners.push(listener);
    },
    removeEventListener: (_type: string, listener: ChangeListener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) {
        listeners.splice(index, 1);
      }
    },
  };

  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mediaQueryList));

  return {
    listeners,
    emitChange: (nextMatches: boolean) => {
      mediaQueryList.matches = nextMatches;
      for (const listener of [...listeners]) {
        listener({ matches: nextMatches } as MediaQueryListEvent);
      }
    },
  };
};

describe('useIsMobile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns false when matchMedia is unavailable', () => {
    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(false);
  });

  it('returns whether the mobile media query currently matches', () => {
    stubMatchMedia(true);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith(MOBILE_MEDIA_QUERY);
  });

  it('updates when the viewport crosses the breakpoint', () => {
    const media = stubMatchMedia(false);

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    act(() => {
      media.emitChange(true);
    });
    expect(result.current).toBe(true);

    act(() => {
      media.emitChange(false);
    });
    expect(result.current).toBe(false);
  });

  it('removes its change listener on unmount', () => {
    const media = stubMatchMedia(false);

    const { unmount } = renderHook(() => useIsMobile());
    expect(media.listeners).toHaveLength(1);

    unmount();
    expect(media.listeners).toHaveLength(0);
  });
});
