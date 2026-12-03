import { LIMITS, type Track } from "./game";

// Pling never calls Spotify's API or embeds its player. It only builds normal
// open.spotify.com links that the host taps, so the song plays in the host's
// own Spotify app, on their own account.

const TRACK_ID = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/;

export function parseSpotifyTrackId(input: string): string | undefined {
  return TRACK_ID.exec(input)?.[1];
}

/** A link that opens the track in Spotify, or a Spotify search when we only know the name. */
export function trackUrl(track: Track): string | null {
  if (track.spotifyId) return `https://open.spotify.com/track/${track.spotifyId}`;
  const query = [track.artist, track.title].filter(Boolean).join(" ");
  return query ? `https://open.spotify.com/search/${encodeURIComponent(query)}` : null;
}

function clip(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.replace(/\s+/g, " ").trim().slice(0, LIMITS.field);
  return v || undefined;
}

/** Validates and trims a track that came from a client. */
export function cleanTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const spotifyId = typeof r.spotifyId === "string" && /^[A-Za-z0-9]{22}$/.test(r.spotifyId) ? r.spotifyId : undefined;
  const track: Track = { title: clip(r.title), artist: clip(r.artist), spotifyId };
  return track.spotifyId || track.title ? track : null;
}

/**
 * One track per line. Accepts Spotify track links/URIs (optionally followed by
 * "Artist - Title"), or plain "Artist - Title" lines.
 */
export function parsePastedTracks(text: string): Track[] {
  const tracks: Track[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const spotifyId = parseSpotifyTrackId(line);
    const rest = line
      .replace(/\S*(?:open\.spotify\.com|spotify:track:)\S*/g, "")
      .replace(/^[\s|,;–—-]+|[\s|,;]+$/g, "")
      .trim();
    let artist: string | undefined;
    let title: string | undefined;
    if (rest) {
      const split = rest.split(/\s+[-–—]\s+/);
      if (split.length >= 2) {
        artist = split[0];
        title = split.slice(1).join(" - ");
      } else {
        title = rest;
      }
    }
    const track = cleanTrack({ spotifyId, artist, title });
    if (track) tracks.push(track);
  }
  return tracks.slice(0, LIMITS.deckTracks);
}

export interface ImportedPlaylist {
  name: string;
  tracks: Track[];
}

/**
 * Reads the JSON files from a Spotify account data export ("Download your
 * data" in Spotify's privacy settings): playlist files (Playlist1.json, ...)
 * and the library file (YourLibrary.json). Parsing is lenient about field names.
 */
export function parseSpotifyExport(json: unknown): ImportedPlaylist[] {
  if (!json || typeof json !== "object") return [];
  const root = json as Record<string, unknown>;
  const out: ImportedPlaylist[] = [];

  if (Array.isArray(root.playlists)) {
    for (const p of root.playlists) {
      if (!p || typeof p !== "object") continue;
      const pl = p as Record<string, unknown>;
      const items = Array.isArray(pl.items) ? pl.items : [];
      const tracks = items.map((item) => exportTrack((item as Record<string, unknown>)?.track ?? item));
      out.push({ name: clip(pl.name) ?? "Playlist", tracks: compact(tracks) });
    }
  }
  if (Array.isArray(root.tracks)) {
    out.push({ name: "Liked songs", tracks: compact(root.tracks.map(exportTrack)) });
  }
  if (Array.isArray(json)) {
    out.push({ name: "Imported tracks", tracks: compact(json.map(exportTrack)) });
  }
  return out.filter((p) => p.tracks.length > 0);
}

function exportTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const uri = [r.trackUri, r.uri, r.spotify_track_uri].find((v) => typeof v === "string") as string | undefined;
  const title = r.trackName ?? r.master_metadata_track_name ?? (typeof r.track === "string" ? r.track : undefined);
  const artist = r.artistName ?? r.master_metadata_album_artist_name ?? r.artist;
  return cleanTrack({ spotifyId: uri ? parseSpotifyTrackId(uri) : undefined, title, artist });
}

function compact(tracks: (Track | null)[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of tracks) {
    if (!t) continue;
    const key = t.spotifyId ?? `${t.artist}|${t.title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= LIMITS.deckTracks) break;
  }
  return out;
}
