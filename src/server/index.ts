import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { builtinDeck, DEFAULT_DECK_ID } from "../shared/decks";
import {
  apply,
  createRoom,
  ensurePlayer,
  GameError,
  isExpired,
  isHostOnly,
  LIMITS,
  nextWakeup,
  setDeck,
  syncPresence,
  tick,
  type ClientMessage,
  type Deck,
  type DeckMeta,
  type GameEvent,
  type Mode,
  type RoomState,
} from "../shared/game";
import { isValidRoomCode } from "../shared/names";
import { cleanTrack } from "../shared/spotify";
import { viewFor, type ServerMessage } from "../shared/view";

interface ConnState {
  playerId: string;
}

const CUSTOM_DECK_ID = "custom";
const PLAYER_ID = /^[A-Za-z0-9_-]{8,64}$/;

const meta = (deck: Deck): DeckMeta => ({ id: deck.id, name: deck.name, size: deck.tracks.length });

/**
 * One Durable Object per room. It holds the room state, persists it to its own
 * storage (so it survives hibernation and deploys), and keeps a single alarm
 * for the next thing that has to happen.
 */
export class Room extends Server<Env> {
  static options = { hibernate: true };

  private room: RoomState | null = null;
  private deck: Deck | null = null;

  async onStart() {
    this.room = (await this.ctx.storage.get<RoomState>("state")) ?? null;
    if (this.room?.deck?.id === CUSTOM_DECK_ID) {
      this.deck = (await this.ctx.storage.get<Deck>("deck")) ?? null;
    } else if (this.room?.deck) {
      this.deck = builtinDeck(this.room.deck.id) ?? null;
    }
  }

  async onConnect(conn: Connection<ConnState>, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    const playerId = url.searchParams.get("pid") ?? "";
    if (!isValidRoomCode(this.name)) return this.reject(conn, "That room code isn't valid");
    if (!PLAYER_ID.test(playerId)) return this.reject(conn, "Missing player id");
    conn.setState({ playerId });

    const now = Date.now();
    let room = this.room;
    if (!room) {
      const mode: Mode = url.searchParams.get("mode") === "ffa" ? "ffa" : "vs";
      this.deck = builtinDeck(DEFAULT_DECK_ID) ?? null;
      room = createRoom(this.name, mode, this.deck && meta(this.deck), now, Math.random);
    }
    try {
      room = ensurePlayer(room, playerId, url.searchParams.get("name") || "Player", now);
    } catch (error) {
      return this.reject(conn, error instanceof GameError ? error.message : "Couldn't join");
    }
    await this.commit(syncPresence(room, this.onlineCounts(), now));
  }

  async onClose(conn: Connection<ConnState>) {
    if (!this.room) return;
    await this.commit(syncPresence(this.room, this.onlineCounts(conn.id), Date.now()));
  }

  async onMessage(conn: Connection<ConnState>, raw: WSMessage) {
    const playerId = conn.state?.playerId;
    if (!this.room || !playerId) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
      if (!msg || typeof msg !== "object" || typeof msg.t !== "string") throw new Error();
    } catch {
      return this.send(conn, { t: "error", message: "Bad message" });
    }

    const now = Date.now();
    try {
      let room = tick(this.room, now);
      let events: GameEvent[] = [];
      if (msg.t === "deck" || msg.t === "customDeck" || msg.t === "ownMusic") {
        if (isHostOnly(msg) && room.hostId !== playerId) throw new GameError("Only the host can do that");
        room = await this.changeDeck(room, msg);
      } else {
        ({ state: room, events } = apply(room, playerId, msg, now, Math.random));
      }
      await this.commit(room);
      for (const event of events) this.broadcast(JSON.stringify({ t: "event", event } satisfies ServerMessage));
    } catch (error) {
      if (!(error instanceof GameError)) console.error("message failed", msg.t, error);
      this.send(conn, { t: "error", message: error instanceof GameError ? error.message : "Something went wrong" });
    }
  }

  async onAlarm() {
    if (!this.room) return;
    const now = Date.now();
    if (isExpired(this.room, now)) {
      // Nobody has been here for a long time: forget the room entirely.
      this.room = null;
      this.deck = null;
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.commit(this.room);
  }

  private async changeDeck(room: RoomState, msg: ClientMessage): Promise<RoomState> {
    if (msg.t === "ownMusic") {
      this.deck = null;
      await this.ctx.storage.delete("deck");
      return setDeck(room, null, Math.random);
    }
    if (msg.t === "deck") {
      const deck = builtinDeck(msg.id);
      if (!deck) throw new GameError("Unknown deck");
      this.deck = deck;
      await this.ctx.storage.delete("deck");
      return setDeck(room, meta(deck), Math.random);
    }
    if (msg.t === "customDeck") {
      if (!Array.isArray(msg.tracks)) throw new GameError("No tracks");
      const tracks = msg.tracks
        .slice(0, LIMITS.deckTracks)
        .map(cleanTrack)
        .filter((t) => t !== null);
      if (tracks.length === 0) throw new GameError("No usable tracks in that list");
      const name = String(msg.name ?? "").trim().slice(0, LIMITS.deckName) || "Imported deck";
      const deck: Deck = { id: CUSTOM_DECK_ID, name, tracks };
      await this.ctx.storage.put("deck", deck);
      this.deck = deck;
      return setDeck(room, meta(deck), Math.random);
    }
    throw new GameError("Unknown deck change");
  }

  /** Applies anything due, saves, re-arms the single alarm and sends every connection its view. */
  private async commit(room: RoomState) {
    const now = Date.now();
    this.room = tick(room, now);
    await this.ctx.storage.put("state", this.room);
    const wake = nextWakeup(this.room);
    if (wake === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(wake, now + 50));
    this.sendViews();
  }

  private sendViews() {
    if (!this.room) return;
    const cache = new Map<string, string>();
    for (const conn of this.getConnections<ConnState>()) {
      const playerId = conn.state?.playerId;
      if (!playerId) continue;
      let payload = cache.get(playerId);
      if (!payload) {
        payload = JSON.stringify({
          t: "state",
          view: viewFor(this.room, this.deck, playerId),
          now: Date.now(),
        } satisfies ServerMessage);
        cache.set(playerId, payload);
      }
      conn.send(payload);
    }
  }

  /** Live connections per player, optionally ignoring one that is closing. */
  private onlineCounts(excludeConnectionId?: string): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const conn of this.getConnections<ConnState>()) {
      const playerId = conn.state?.playerId;
      if (!playerId || conn.id === excludeConnectionId) continue;
      counts[playerId] = (counts[playerId] ?? 0) + 1;
    }
    return counts;
  }

  private send(conn: Connection, msg: ServerMessage) {
    conn.send(JSON.stringify(msg));
  }

  private reject(conn: Connection, message: string) {
    this.send(conn, { t: "error", message });
    conn.close(4000, message);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
