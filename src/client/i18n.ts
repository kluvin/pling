import { m } from "../paraglide/messages.js";
import { getLocale, locales, setLocale, type Locale } from "../paraglide/runtime.js";

export { getLocale, locales, m, setLocale, type Locale };

export const LOCALE_NAMES: Record<Locale, string> = { en: "English", nb: "Norsk" };

const STORAGE_KEY = "PARAGLIDE_LOCALE";

/**
 * Paraglide matches the browser language exactly, so "no" and "nn" (common on
 * Norwegian phones) wouldn't pick Bokmål. Map them before the first render.
 */
export function initLocale() {
  try {
    if (!localStorage.getItem(STORAGE_KEY)) {
      const norwegian = navigator.languages?.some((l) => /^(no|nb|nn)\b/i.test(l));
      if (norwegian && getLocale() !== "nb") setLocale("nb", { reload: false });
    }
  } catch {
    // Storage blocked: fall back to Paraglide's own detection.
  }
  document.documentElement.lang = getLocale();
}

// The server sends errors in English; show the ones we know in the user's language.
const SERVER_ERRORS: Record<string, () => string> = {
  "Locked out this round": m.err_locked_out,
  "Name can't be empty": m.err_name_empty,
  "No round running": m.err_no_round,
  "No songs are on more than one list yet": m.err_no_common,
  "No usable songs in that list": m.err_no_usable,
  "Nobody has added music yet": m.err_nobody_added,
  "Nobody has buzzed": m.err_nobody_buzzed,
  "Nothing to buzz for right now": m.err_nothing_to_buzz,
  "Only the host can do that": m.err_host_only,
  "Pick a team first": m.err_pick_team,
  "Pick a team to buzz for": m.err_pick_team_buzz,
  "Room is full": m.err_room_full,
  "Round already running": m.err_round_running,
  "That isn't a Spotify share link": m.err_not_spotify,
  "That player isn't here": m.err_player_gone,
  "The host can't buzz": m.err_host_cant_buzz,
  "The host is still here": m.err_host_here,
  "That room code isn't valid": m.err_bad_room,
  "Something went wrong": m.err_generic,
};

export function translateServerError(message: string): string {
  return SERVER_ERRORS[message]?.() ?? message;
}

/** "Ola", "Ola and Kari", "Ola, Kari and Per". */
export function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} ${m.and()} ${names.at(-1)}` : (names[0] ?? "");
}
