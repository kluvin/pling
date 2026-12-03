import { secondsLeft } from "../format";

export function Countdown({ until, now, total, tone = "stone" }: { until: number; now: number; total: number; tone?: "stone" | "amber" }) {
  const left = Math.max(0, until - now);
  const pct = Math.min(100, (left / (total * 1000)) * 100);
  const bar = tone === "amber" ? "bg-amber-500" : "bg-ink";
  return (
    <div className="w-full space-y-1" aria-live="off">
      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
        <div className={`h-full ${bar} transition-[width] duration-100 ease-linear`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-center text-sm tabular-nums text-stone-500">{secondsLeft(until, now)}s</p>
    </div>
  );
}
