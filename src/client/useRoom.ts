import usePartySocket from "partysocket/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, GameEvent, Mode } from "../shared/game";
import type { RoomView, ServerMessage } from "../shared/view";
import { playerId, savedName } from "./identity";
import { translateServerError } from "./i18n";

export interface RoomConnection {
  view: RoomView | null;
  connected: boolean;
  error: string | null;
  lastBuzz: (GameEvent & { at: number }) | null;
  /** Server time minus local time, so countdowns match the server. */
  clockOffset: number;
  send: (msg: ClientMessage) => void;
}

export function useRoom(code: string, mode: Mode | null): RoomConnection {
  const [view, setView] = useState<RoomView | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastBuzz, setLastBuzz] = useState<RoomConnection["lastBuzz"]>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const errorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const socket = usePartySocket({
    party: "room",
    room: code,
    query: { pid: playerId(), name: savedName(), ...(mode ? { mode } : {}) },
    onOpen: () => setConnected(true),
    onClose: () => setConnected(false),
    onMessage(event) {
      const msg = JSON.parse(event.data as string) as ServerMessage;
      if (msg.t === "state") {
        setView(msg.view);
        setClockOffset(msg.now - Date.now());
      } else if (msg.t === "event" && msg.event.t === "buzz") {
        setLastBuzz({ ...msg.event, at: Date.now() });
        ringBell();
      } else if (msg.t === "error") {
        setError(translateServerError(msg.message));
        clearTimeout(errorTimer.current);
        errorTimer.current = setTimeout(() => setError(null), 3500);
      }
    },
  });

  const send = useCallback((msg: ClientMessage) => socket.send(JSON.stringify(msg)), [socket]);
  return { view, connected, error, lastBuzz, clockOffset, send };
}

/** Re-renders every `ms` while `active`, for countdowns. */
export function useNow(active: boolean, offset: number, ms = 100): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    if (!active) return;
    const id = setInterval(() => setNow(Date.now() + offset), ms);
    return () => clearInterval(id);
  }, [active, offset, ms]);
  return now;
}

// --- Bell -------------------------------------------------------------------
// Mobile browsers only allow audio after a user gesture, so the bell is
// "unlocked" silently on the first tap anywhere.

let bell: HTMLAudioElement | null = null;

function getBell(): HTMLAudioElement {
  bell ??= new Audio("/audio/bell.mp3");
  return bell;
}

if (typeof document !== "undefined") {
  const unlock = () => {
    const audio = getBell();
    audio.muted = true;
    audio
      .play()
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
      })
      .catch(() => {})
      .finally(() => (audio.muted = false));
    document.removeEventListener("pointerdown", unlock);
  };
  document.addEventListener("pointerdown", unlock);
}

function ringBell() {
  const audio = getBell();
  audio.currentTime = 0;
  audio.play().catch(() => {});
}
