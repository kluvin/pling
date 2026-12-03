import { useCallback, useEffect, useState } from "react";

type FsDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const doc = () => document as FsDocument;
const isFullscreen = () => Boolean(doc().fullscreenElement ?? doc().webkitFullscreenElement);

/** Launched from the home screen as an app (already full screen, e.g. on iPhone). */
export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: fullscreen)").matches ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

/**
 * Browser full screen (Android, desktop, iPad) plus a screen wake lock while it's
 * on, so a buzzer phone doesn't go to sleep mid-game. iPhone Safari has no
 * full-screen API for pages; there, adding Pling to the home screen does it.
 */
export function useFullscreen() {
  const root = document.documentElement as FsElement;
  const supported = Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen);
  const [active, setActive] = useState(isFullscreen);

  useEffect(() => {
    const sync = () => setActive(isFullscreen());
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  // Keep the screen on while full screen (or running as a home-screen app).
  useEffect(() => {
    if (!(active || isStandalone()) || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (cancelled) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request); // the lock is dropped when the tab is hidden
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, [active]);

  const toggle = useCallback(() => {
    if (isFullscreen()) {
      (document.exitFullscreen ?? doc().webkitExitFullscreen)?.call(document).catch(() => {});
    } else {
      (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root).catch(() => {});
    }
  }, [root]);

  return { supported, active, toggle };
}
