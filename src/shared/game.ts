// Pure game rules. No I/O, no timers, no randomness of its own: the room server
// passes in `now` and an `rng`, which keeps every rule unit-testable.
//
// How the old Elixir bugs are designed out here:
// - Timers (bug 1): there is no tick chain. A round stores its end time, and
//   `nextWakeup` returns the single earliest moment the server must act. The
//   server keeps exactly one Durable Object alarm set to that moment.
// - Room lifecycle (bugs 2, 3): presence is recomputed from the live
//   connections (`syncPresence`), never counted by hand, and nobody stops the
//   room process. Idle rooms are deleted by the same single alarm.
// - Duplicate events (bug 4): the server sends each event once per connection.
// - Shape mix-ups and empty decks (bugs 5, 6): one typed state shape, and the
//   queue holds track indexes, with empty decks handled explicitly.
// - Lost host (bug 7): when the host goes offline another player is promoted
//   after a grace period, and anyone can take over straight away.

export type Mode = "vs" | "ffa";
export type Team = "red" | "blue";
export const TEAMS: readonly Team[] = ["red", "blue"];
/** Where a player sits in versus mode. "shared" is one device used by both teams. */
export type Seat = Team | "shared" | null;

export interface Track {
  title?: string;
  artist?: string;
  spotifyId?: string;
  /** In a blend: names of the players whose lists had this song. */
  from?: string[];
}

export interface Deck {
  id: string;
  name: string;
  tracks: Track[];
}

export interface DeckMeta {
  id: string;
  name: string;
  size: number;
}

/**
 * A link to music that lives in Spotify: a Spotify Blend, a collaborative
 * playlist or a Jam. Pling only shows the link; everything else happens in
 * people's own Spotify apps.
 */
export type SpotifyLinkKind = "blend" | "collab" | "jam";
export const SPOTIFY_LINK_KINDS: readonly SpotifyLinkKind[] = ["blend", "collab", "jam"];

export interface SpotifyLink {
  kind: SpotifyLinkKind;
  url: string;
}

/** A playlist a player added to the room for blending. The tracks live in server storage. */
export interface Contribution {
  playlist: string;
  size: number;
}

export interface BlendStats {
  /** Songs that are on at least two players' lists. */
  shared: number;
  /** Distinct songs across all lists. */
  total: number;
}

export interface Player {
  id: string;
  name: string;
  seat: Seat;
  joinedAt: number;
  online: boolean;
}

export type Round =
  | { phase: "idle" }
  | { phase: "playing"; endsAt: number; lockedOut: string[] }
  | {
      phase: "buzzed";
      playerId: string;
      key: string;
      answerEndsAt: number;
      /** Listening time left when the buzz happened, restored on a wrong answer. */
      remainingMs: number;
      lockedOut: string[];
    }
  | { phase: "over"; outcome: "correct" | "timeout" | "skipped"; key?: string };

export interface Settings {
  roundSeconds: number;
  answerSeconds: number;
}

export interface RoomState {
  code: string;
  mode: Mode;
  createdAt: number;
  hostId: string | null;
  /** When the host's last connection closed; null while the host is online. */
  hostLeftAt: number | null;
  players: Record<string, Player>;
  /** Keyed by team in versus mode, by player id in free-for-all. */
  scores: Record<string, number>;
  settings: Settings;
  /** Null means "own music": the host plays songs from any app. */
  deck: DeckMeta | null;
  /** In own-music mode: an optional Spotify Blend, collaborative playlist or Jam everyone can join. */
  spotifyLink: SpotifyLink | null;
  queue: number[];
  trackIndex: number | null;
  revealed: boolean;
  round: Round;
  roundNo: number;
  /** When the last connection closed; null while anyone is connected. */
  emptySince: number | null;
  /** Playlists players have added, keyed by player id. */
  contributions: Record<string, Contribution>;
  blendStats: BlendStats;
  /** Bumped whenever a contribution changes, so the host can see a blend is out of date. */
  contribVersion: number;
  /** `contribVersion` when the current blend deck was built; null if the deck isn't a blend. */
  blendVersion: number | null;
}

export type ClientMessage =
  | { t: "rename"; name: string }
  | { t: "seat"; seat: Exclude<Seat, null> }
  | { t: "buzz"; team?: Team }
  | { t: "start" }
  | { t: "judge"; correct: boolean }
  | { t: "skip" }
  | { t: "next" }
  | { t: "reveal"; revealed: boolean }
  | { t: "score"; key: string; delta: number }
  | { t: "resetScores" }
  | { t: "settings"; roundSeconds?: number; answerSeconds?: number }
  | { t: "mode"; mode: Mode }
  | { t: "claimHost" }
  | { t: "makeHost"; playerId: string }
  // Deck changes are resolved by the server (it owns the track lists).
  | { t: "deck"; id: string }
  | { t: "customDeck"; name: string; tracks: Track[] }
  | { t: "ownMusic" }
  // Blend: anyone can add or remove their own list; the host builds the blend.
  | { t: "contribute"; playlist: string; tracks: Track[] }
  | { t: "withdraw" }
  | { t: "blend"; size: number; commonOnly: boolean }
  | { t: "spotifyLink"; kind: SpotifyLinkKind; url: string };

export type GameEvent = { t: "buzz"; playerId: string; name: string; key: string };

export const LIMITS = {
  name: 24,
  deckName: 60,
  field: 200,
  deckTracks: 1000,
  players: 50,
  roundSeconds: [5, 120] as const,
  answerSeconds: [3, 60] as const,
};

export const HOST_GRACE_MS = 20_000;
export const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
export const DEFAULT_SETTINGS: Settings = { roundSeconds: 30, answerSeconds: 7 };
export const BLEND_SIZES = [25, 50, 100, 250] as const;

export type Rng = () => number;

export class GameError extends Error {}

export function createRoom(code: string, mode: Mode, deck: DeckMeta | null, now: number, rng: Rng): RoomState {
  const state: RoomState = {
    code,
    mode,
    createdAt: now,
    hostId: null,
    hostLeftAt: null,
    players: {},
    scores: initialScores(mode),
    settings: { ...DEFAULT_SETTINGS },
    deck: null,
    spotifyLink: null,
    queue: [],
    trackIndex: null,
    revealed: false,
    round: { phase: "idle" },
    roundNo: 1,
    emptySince: null,
    contributions: {},
    blendStats: { shared: 0, total: 0 },
    contribVersion: 0,
    blendVersion: null,
  };
  return setDeck(state, deck, rng);
}

function initialScores(mode: Mode): Record<string, number> {
  return mode === "vs" ? { red: 0, blue: 0 } : {};
}

export function cleanName(name: unknown): string {
  const cleaned = String(name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.name);
  if (!cleaned) throw new GameError("Name can't be empty");
  return cleaned;
}

/** Adds the player if new. Presence is updated separately by `syncPresence`. */
export function ensurePlayer(state: RoomState, id: string, name: string, now: number): RoomState {
  if (state.players[id]) return state;
  if (Object.keys(state.players).length >= LIMITS.players) throw new GameError("Room is full");
  const player: Player = { id, name: cleanName(name), seat: null, joinedAt: now, online: false };
  const scores = state.mode === "ffa" ? { ...state.scores, [id]: state.scores[id] ?? 0 } : state.scores;
  return { ...state, players: { ...state.players, [id]: player }, scores };
}

/**
 * Recomputes who is online from the server's live connection count per player.
 * This is the only place presence changes.
 */
export function syncPresence(state: RoomState, online: Record<string, number>, now: number): RoomState {
  const players: Record<string, Player> = {};
  for (const [id, p] of Object.entries(state.players)) {
    players[id] = { ...p, online: (online[id] ?? 0) > 0 };
  }
  let next: RoomState = { ...state, players };

  const anyoneOnline = Object.values(players).some((p) => p.online);
  next.emptySince = anyoneOnline ? null : (state.emptySince ?? now);

  if (!next.hostId || !players[next.hostId]) {
    next = promoteHost(next, null);
  }
  const host = next.hostId ? players[next.hostId] : undefined;
  if (host?.online) next.hostLeftAt = null;
  else if (host) next.hostLeftAt = state.hostLeftAt ?? now;
  return next;
}

/** Earliest-joined online player other than `exclude` becomes host. */
function promoteHost(state: RoomState, exclude: string | null): RoomState {
  const candidate = Object.values(state.players)
    .filter((p) => p.online && p.id !== exclude)
    .sort((a, b) => a.joinedAt - b.joinedAt)[0];
  if (!candidate) return state;
  return { ...state, hostId: candidate.id, hostLeftAt: null };
}

/** Applies everything that is due at `now`. Safe to call any number of times. */
export function tick(state: RoomState, now: number): RoomState {
  let next = state;
  if (next.round.phase === "playing" && now >= next.round.endsAt) {
    next = { ...next, round: { phase: "over", outcome: "timeout" }, revealed: true };
  }
  if (next.hostLeftAt !== null && now - next.hostLeftAt >= HOST_GRACE_MS) {
    next = promoteHost(next, next.hostId);
  }
  return next;
}

/** Whether the room has been empty long enough to delete. */
export function isExpired(state: RoomState, now: number): boolean {
  return state.emptySince !== null && now - state.emptySince >= ROOM_TTL_MS;
}

/** The single next moment the server has to wake up, or null for never. */
export function nextWakeup(state: RoomState): number | null {
  const times: number[] = [];
  if (state.round.phase === "playing") times.push(state.round.endsAt);
  const someoneCanTakeOver = Object.values(state.players).some((p) => p.online && p.id !== state.hostId);
  if (state.hostLeftAt !== null && someoneCanTakeOver) times.push(state.hostLeftAt + HOST_GRACE_MS);
  if (state.emptySince !== null) times.push(state.emptySince + ROOM_TTL_MS);
  return times.length ? Math.min(...times) : null;
}

export function shuffledIndexes(size: number, rng: Rng, avoidFirst: number | null = null): number[] {
  const out = Array.from({ length: size }, (_, i) => i);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Don't repeat the track that was just played when the queue wraps around.
  if (avoidFirst !== null && out.length > 1 && out[0] === avoidFirst) {
    [out[0], out[out.length - 1]] = [out[out.length - 1], out[0]];
  }
  return out;
}

/** Records that a player added (or with `null`, removed) their list. */
export function setContribution(
  state: RoomState,
  playerId: string,
  contribution: Contribution | null,
  stats: BlendStats,
): RoomState {
  const contributions = { ...state.contributions };
  if (contribution) contributions[playerId] = contribution;
  else delete contributions[playerId];
  return { ...state, contributions, blendStats: stats, contribVersion: state.contribVersion + 1 };
}

/** Switches deck and puts its first track up, without skipping any. */
export function setDeck(state: RoomState, deck: DeckMeta | null, rng: Rng): RoomState {
  const base: RoomState = {
    ...state,
    deck,
    blendVersion: null,
    spotifyLink: null,
    queue: [],
    trackIndex: null,
    revealed: false,
    round: { phase: "idle" },
  };
  if (!deck || deck.size === 0) return { ...base, deck: null };
  const [first, ...rest] = shuffledIndexes(deck.size, rng);
  return { ...base, trackIndex: first, queue: rest };
}

function advance(state: RoomState, rng: Rng): RoomState {
  let { queue, trackIndex } = state;
  if (state.deck && state.deck.size > 0) {
    if (queue.length === 0) queue = shuffledIndexes(state.deck.size, rng, trackIndex);
    [trackIndex, ...queue] = queue;
  } else {
    trackIndex = null;
  }
  return {
    ...state,
    queue,
    trackIndex,
    revealed: false,
    round: { phase: "idle" },
    roundNo: state.roundNo + 1,
  };
}

function scoreKeyFor(state: RoomState, player: Player, team?: Team): string {
  if (state.mode === "ffa") return player.id;
  if (player.seat === "shared") {
    if (!team || !TEAMS.includes(team)) throw new GameError("Pick a team to buzz for");
    return team;
  }
  if (!player.seat) throw new GameError("Pick a team first");
  return player.seat;
}

function isValidScoreKey(state: RoomState, key: string): boolean {
  return state.mode === "vs" ? (TEAMS as readonly string[]).includes(key) : key in state.players;
}

function clampInt(value: unknown, [min, max]: readonly [number, number]): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, Math.round(value)));
}

const HOST_ONLY = new Set<ClientMessage["t"]>([
  "start",
  "judge",
  "skip",
  "next",
  "reveal",
  "score",
  "resetScores",
  "settings",
  "mode",
  "makeHost",
  "deck",
  "customDeck",
  "ownMusic",
  "blend",
  "spotifyLink",
]);

export function isHostOnly(msg: ClientMessage): boolean {
  return HOST_ONLY.has(msg.t);
}

export interface ApplyResult {
  state: RoomState;
  events: GameEvent[];
}

/** Messages that need the server's track storage; it handles them and calls `setDeck`/`setContribution`. */
export const MUSIC_MESSAGES = new Set<ClientMessage["t"]>([
  "deck",
  "customDeck",
  "ownMusic",
  "contribute",
  "withdraw",
  "blend",
  "spotifyLink",
]);

/** Plays music from a Spotify link: own-music rounds, with the link shown to everyone. */
export function setSpotifyLink(state: RoomState, link: SpotifyLink, rng: Rng): RoomState {
  return { ...setDeck(state, null, rng), spotifyLink: link };
}

/** Applies one player message (all but the music messages above). */
export function apply(state: RoomState, playerId: string, msg: ClientMessage, now: number, rng: Rng): ApplyResult {
  state = tick(state, now);
  const player = state.players[playerId];
  if (!player) throw new GameError("Unknown player");
  const isHost = state.hostId === playerId;
  if (isHostOnly(msg) && !isHost) throw new GameError("Only the host can do that");
  const { round } = state;
  const events: GameEvent[] = [];

  switch (msg.t) {
    case "rename": {
      const name = cleanName(msg.name);
      state = { ...state, players: { ...state.players, [playerId]: { ...player, name } } };
      break;
    }
    case "seat": {
      if (!["red", "blue", "shared"].includes(msg.seat)) throw new GameError("Unknown team");
      state = { ...state, players: { ...state.players, [playerId]: { ...player, seat: msg.seat } } };
      break;
    }
    case "buzz": {
      if (isHost) throw new GameError("The host can't buzz");
      if (round.phase !== "playing") throw new GameError("Nothing to buzz for right now");
      const key = scoreKeyFor(state, player, msg.team);
      if (round.lockedOut.includes(key)) throw new GameError("Locked out this round");
      state = {
        ...state,
        round: {
          phase: "buzzed",
          playerId,
          key,
          answerEndsAt: now + state.settings.answerSeconds * 1000,
          remainingMs: Math.max(0, round.endsAt - now),
          lockedOut: round.lockedOut,
        },
      };
      events.push({ t: "buzz", playerId, name: player.name, key });
      break;
    }
    case "start": {
      if (round.phase === "playing" || round.phase === "buzzed") throw new GameError("Round already running");
      if (round.phase === "over") state = advance(state, rng);
      state = {
        ...state,
        round: { phase: "playing", endsAt: now + state.settings.roundSeconds * 1000, lockedOut: [] },
      };
      break;
    }
    case "judge": {
      if (round.phase !== "buzzed") throw new GameError("Nobody has buzzed");
      if (msg.correct) {
        state = {
          ...state,
          scores: { ...state.scores, [round.key]: (state.scores[round.key] ?? 0) + 1 },
          round: { phase: "over", outcome: "correct", key: round.key },
          revealed: true,
        };
      } else {
        const lockedOut = [...round.lockedOut, round.key];
        const everyoneOut = state.mode === "vs" && TEAMS.every((t) => lockedOut.includes(t));
        state = everyoneOut
          ? { ...state, round: { phase: "over", outcome: "timeout" }, revealed: true }
          : { ...state, round: { phase: "playing", endsAt: now + round.remainingMs, lockedOut } };
      }
      break;
    }
    case "skip": {
      if (round.phase !== "playing" && round.phase !== "buzzed") throw new GameError("No round running");
      state = { ...state, round: { phase: "over", outcome: "skipped" }, revealed: true };
      break;
    }
    case "next": {
      state = advance(state, rng);
      break;
    }
    case "reveal": {
      state = { ...state, revealed: Boolean(msg.revealed) };
      break;
    }
    case "score": {
      if (!isValidScoreKey(state, msg.key)) throw new GameError("Unknown team or player");
      const delta = Math.sign(Number(msg.delta)) || 0;
      state = { ...state, scores: { ...state.scores, [msg.key]: (state.scores[msg.key] ?? 0) + delta } };
      break;
    }
    case "resetScores": {
      state = { ...state, scores: freshScores(state) };
      break;
    }
    case "settings": {
      const roundSeconds = clampInt(msg.roundSeconds, LIMITS.roundSeconds) ?? state.settings.roundSeconds;
      const answerSeconds = clampInt(msg.answerSeconds, LIMITS.answerSeconds) ?? state.settings.answerSeconds;
      state = { ...state, settings: { roundSeconds, answerSeconds } };
      break;
    }
    case "mode": {
      if (msg.mode !== "vs" && msg.mode !== "ffa") throw new GameError("Unknown mode");
      if (msg.mode !== state.mode) {
        state = { ...state, mode: msg.mode, round: { phase: "idle" } };
        state = { ...state, scores: freshScores(state) };
      }
      break;
    }
    case "claimHost": {
      if (isHost) break;
      const host = state.hostId ? state.players[state.hostId] : undefined;
      if (host?.online) throw new GameError("The host is still here");
      state = { ...state, hostId: playerId, hostLeftAt: null };
      break;
    }
    case "makeHost": {
      const target = state.players[msg.playerId];
      if (!target?.online) throw new GameError("That player isn't here");
      state = { ...state, hostId: target.id, hostLeftAt: null };
      break;
    }
    case "deck":
    case "customDeck":
    case "ownMusic":
    case "contribute":
    case "withdraw":
    case "blend":
    case "spotifyLink":
      throw new GameError("Music changes are handled by the server");
    default:
      throw new GameError("Unknown message");
  }
  return { state, events };
}

function freshScores(state: RoomState): Record<string, number> {
  if (state.mode === "vs") return initialScores("vs");
  return Object.fromEntries(Object.keys(state.players).map((id) => [id, 0]));
}
