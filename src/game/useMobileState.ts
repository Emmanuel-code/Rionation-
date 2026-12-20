import { useEffect, useState } from 'react';

function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
}

function detectPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.visualViewport?.width || window.innerWidth;
  const h = window.visualViewport?.height || window.innerHeight;
  return h > w;
}

export function useMobileState() {
  const [isTouch, setIsTouch] = useState<boolean>(detectTouch);
  const [isPortrait, setIsPortrait] = useState<boolean>(detectPortrait);

  useEffect(() => {
    const update = () => {
      setIsPortrait(detectPortrait());
      if (detectTouch()) setIsTouch(true);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setIsTouch(true);
    };
    const mq = window.matchMedia?.('(pointer: coarse)');
    const onMq = () => {
      if (mq?.matches) setIsTouch(true);
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    mq?.addEventListener?.('change', onMq);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.removeEventListener('pointerdown', onPointerDown);
      mq?.removeEventListener?.('change', onMq);
    };
  }, []);

  return { isTouch, isPortrait };
}

export async function lockLandscapeOrientation(requestFs = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (requestFs && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => undefined);
    }
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape') => Promise<void>;
    };
    if (orient?.lock) {
      await orient.lock('landscape');
      return true;
    }
  } catch {
    // Gracefully ignored on browsers/iframes that disallow programmatic orientation lock (e.g., iOS Safari).
  }
  return false;
}

