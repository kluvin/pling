import type { RoomView } from "../shared/view";

export const TEAM_NAMES: Record<string, string> = { red: "Red", blue: "Blue" };

/** "Red" / "Blue" in versus mode, the player's name in free-for-all. */
export function keyName(view: RoomView, key: string | undefined): string {
  if (!key) return "";
  if (view.mode === "vs") return TEAM_NAMES[key] ?? key;
  return view.players.find((p) => p.id === key)?.name ?? "Someone";
}

export function playerName(view: RoomView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? "Someone";
}

export function secondsLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}
