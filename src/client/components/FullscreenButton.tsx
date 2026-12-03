import { m } from "../i18n";
import { isStandalone, useFullscreen } from "../useFullscreen";
import { Button } from "./ui";

/** Full screen on browsers that allow it; on iPhone, a hint to add Pling to the home screen. */
export function FullscreenButton({ className = "" }: { className?: string }) {
  const { supported, active, toggle } = useFullscreen();
  if (isStandalone()) return null;
  if (!supported) return <p className={`text-center text-xs text-stone-500 ${className}`}>{m.fullscreen_ios_hint()}</p>;
  return (
    <Button variant="ghost" className={className} onClick={toggle}>
      {active ? m.fullscreen_exit() : m.fullscreen_enter()}
    </Button>
  );
}
