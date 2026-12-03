import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { blendStats, buildBlend, type BlendInput } from "../shared/blend";
import { builtinDeck, DEFAULT_DECK_ID } from "../shared/decks";
import {
  apply,
  createRoom,
  ensurePlayer,
  GameError,
  isExpired,
  isHostOnly,
  LIMITS,
  MUSIC_MESSAGES,
  nextWakeup,
  setContribution,
  setDeck,
  setSpotifyLink,
  SPOTIFY_LINK_KINDS,
  syncPresence,
  tick,
  type ClientMessage,
  type Deck,
  type DeckMeta,
  type GameEvent,
  type Mode,
  type RoomState,
  type Track,
} from "../shared/game";
import { isValidRoomCode } from "../shared/names";
import { cleanSpotifyShareUrl, cleanTrack } from "../shared/spotify";
import { viewFor, type ServerMessage } from "../shared/view";

interface ConnState {
  playerId: string;
}

const CUSTOM_DECK_ID = "custom";
const BLEND_DECK_ID = "blend";
const CONTRIB_PREFIX = "contrib:";

interface StoredContribution {
  playlist: string;
  tracks: Track[];
}
const PLAYER_ID = /^[A-Za-z0-9_-]{8,64}$/;

const meta = (deck: Deck): DeckMeta => ({ id: deck.id, name: deck.name, size: deck.tracks.length });

function cleanTracks(raw: unknown): Track[] {
  if (!Array.isArray(raw)) throw new GameError("No tracks");
  const tracks = raw
    .slice(0, LIMITS.deckTracks)
    .map(cleanTrack)
    .filter((t) => t !== null);
  if (tracks.length === 0) throw new GameError("No usable songs in that list");
  return tracks;
}

function cleanListName(raw: unknown, fallback: string): string {
  return String(raw ?? "").trim().slice(0, LIMITS.deckName) || fallback;
}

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
    const stored = await this.ctx.storage.get<RoomState>("state");
    // Fill in fields added after a room was first saved.
    this.room = stored
      ? {
          ...stored,
          contributions: stored.contributions ?? {},
          blendStats: stored.blendStats ?? { shared: 0, total: 0 },
          contribVersion: stored.contribVersion ?? 0,
          blendVersion: stored.blendVersion ?? null,
          spotifyLink: stored.spotifyLink ?? null,
        }
      : null;
    if (this.room?.deck?.id === CUSTOM_DECK_ID || this.room?.deck?.id === BLEND_DECK_ID) {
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
      if (MUSIC_MESSAGES.has(msg.t)) {
        if (isHostOnly(msg) && room.hostId !== playerId) throw new GameError("Only the host can do that");
        if (!room.players[playerId]) throw new GameError("Unknown player");
        room = await this.changeMusic(room, playerId, msg);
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

  private async changeMusic(room: RoomState, playerId: string, msg: ClientMessage): Promise<RoomState> {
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
      const deck: Deck = { id: CUSTOM_DECK_ID, name: cleanListName(msg.name, "Imported deck"), tracks: cleanTracks(msg.tracks) };
      await this.ctx.storage.put("deck", deck);
      this.deck = deck;
      return setDeck(room, meta(deck), Math.random);
    }
    if (msg.t === "contribute" || msg.t === "withdraw") {
      const key = CONTRIB_PREFIX + playerId;
      let contribution: StoredContribution | null = null;
      if (msg.t === "contribute") {
        contribution = { playlist: cleanListName(msg.playlist, "My music"), tracks: cleanTracks(msg.tracks) };
        await this.ctx.storage.put(key, contribution);
      } else {
        await this.ctx.storage.delete(key);
      }
      const inputs = await this.blendInputs(room);
      return setContribution(
        room,
        playerId,
        contribution && { playlist: contribution.playlist, size: contribution.tracks.length },
        blendStats(inputs),
      );
    }
    if (msg.t === "blend") {
      const inputs = await this.blendInputs(room);
      if (inputs.length === 0) throw new GameError("Nobody has added music yet");
      const size = Math.min(LIMITS.deckTracks, Math.max(1, Math.floor(Number(msg.size)) || 50));
      const tracks = buildBlend(inputs, { size, commonOnly: Boolean(msg.commonOnly) }, Math.random);
      if (tracks.length === 0) throw new GameError("No songs are on more than one list yet");
      const names = inputs.map((i) => i.name);
      const name = `Blend: ${names.length > 3 ? `${names.slice(0, 3).join(", ")} +${names.length - 3}` : names.join(", ")}`;
      const deck: Deck = { id: BLEND_DECK_ID, name: name.slice(0, LIMITS.deckName), tracks };
      await this.ctx.storage.put("deck", deck);
      this.deck = deck;
      return { ...setDeck(room, meta(deck), Math.random), blendVersion: room.contribVersion };
    }
    if (msg.t === "spotifyLink") {
      if (!SPOTIFY_LINK_KINDS.includes(msg.kind)) throw new GameError("Unknown kind of link");
      const url = cleanSpotifyShareUrl(msg.url);
      if (!url) throw new GameError("That isn't a Spotify share link");
      this.deck = null;
      await this.ctx.storage.delete("deck");
      return setSpotifyLink(room, { kind: msg.kind, url }, Math.random);
    }
    throw new GameError("Unknown music change");
  }

  /** Every player's added list, labelled with their current name. */
  private async blendInputs(room: RoomState): Promise<BlendInput[]> {
    const stored = await this.ctx.storage.list<StoredContribution>({ prefix: CONTRIB_PREFIX });
    const lists: { joinedAt: number; input: BlendInput }[] = [];
    for (const [key, c] of stored) {
      const player = room.players[key.slice(CONTRIB_PREFIX.length)];
      if (player && c.tracks.length) lists.push({ joinedAt: player.joinedAt, input: { name: player.name, tracks: c.tracks } });
    }
    // Storage keys are random ids; list players in the order they joined.
    return lists.sort((a, b) => a.joinedAt - b.joinedAt).map((l) => l.input);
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
