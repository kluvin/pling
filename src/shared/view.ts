import type { BlendStats, Deck, DeckMeta, GameEvent, Mode, Round, RoomState, Seat, Settings, SpotifyLink } from "./game";
import { trackUrl } from "./spotify";

export interface TrackView {
  title?: string;
  artist?: string;
  url: string | null;
  /** In a blend: whose lists the song came from. */
  from?: string[];
}

export interface ContributionView {
  playerId: string;
  playerName: string;
  playlist: string;
  size: number;
}

export interface PlayerView {
  id: string;
  name: string;
  seat: Seat;
  online: boolean;
}

export interface RoomView {
  code: string;
  mode: Mode;
  you: string;
  hostId: string | null;
  hostOnline: boolean;
  players: PlayerView[];
  scores: Record<string, number>;
  settings: Settings;
  deck: DeckMeta | null;
  spotifyLink: SpotifyLink | null;
  roundNo: number;
  round: Round;
  revealed: boolean;
  /** Only sent to the host, or to everyone once revealed, so players can't peek. */
  track: TrackView | null;
  contributions: ContributionView[];
  blendStats: BlendStats;
  /** The deck is a blend and someone has added or removed a list since it was built. */
  blendOutdated: boolean;
}

export type ServerMessage =
  | { t: "state"; view: RoomView; now: number }
  | { t: "event"; event: GameEvent }
  | { t: "error"; message: string };

export function viewFor(state: RoomState, deck: Deck | null, you: string): RoomView {
  const isHost = state.hostId === you;
  const raw = deck && state.trackIndex !== null ? deck.tracks[state.trackIndex] : undefined;
  const track =
    raw && (isHost || state.revealed) ? { title: raw.title, artist: raw.artist, url: trackUrl(raw), from: raw.from } : null;
  const host = state.hostId ? state.players[state.hostId] : undefined;
  return {
    code: state.code,
    mode: state.mode,
    you,
    hostId: state.hostId,
    hostOnline: Boolean(host?.online),
    players: Object.values(state.players)
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map(({ id, name, seat, online }) => ({ id, name, seat, online })),
    scores: state.scores,
    settings: state.settings,
    deck: state.deck,
    spotifyLink: state.spotifyLink,
    roundNo: state.roundNo,
    round: state.round,
    revealed: state.revealed,
    track,
    contributions: Object.entries(state.contributions).map(([playerId, c]) => ({
      playerId,
      playerName: state.players[playerId]?.name ?? "Someone",
      playlist: c.playlist,
      size: c.size,
    })),
    blendStats: state.blendStats,
    blendOutdated: state.blendVersion !== null && state.blendVersion !== state.contribVersion,
  };
}
