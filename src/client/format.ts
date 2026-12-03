import type { RoomView } from "../shared/view";
import { m } from "./i18n";

export const teamName = (team: string): string => (team === "red" ? m.red() : team === "blue" ? m.blue() : team);

/** "Red" / "Blue" in versus mode, the player's name in free-for-all. */
export function keyName(view: RoomView, key: string | undefined): string {
  if (!key) return "";
  if (view.mode === "vs") return teamName(key);
  return view.players.find((p) => p.id === key)?.name ?? m.someone();
}

export function playerName(view: RoomView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? m.someone();
}

export function secondsLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}
