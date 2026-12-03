import { LIMITS, type Track } from "./game";

// Pling never calls Spotify's API or embeds its player. It only builds normal
// open.spotify.com links that the host taps, so the song plays in the host's
// own Spotify app, on their own account.

const TRACK_ID_SOURCE = String.raw`(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})`;
const TRACK_ID = new RegExp(TRACK_ID_SOURCE);

export function parseSpotifyTrackId(input: string): string | undefined {
  return TRACK_ID.exec(input)?.[1];
}

function allTrackIds(input: string): string[] {
  return [...input.matchAll(new RegExp(TRACK_ID_SOURCE, "g"))].map((m) => m[1]);
}

// Hosts that Spotify uses for share links (open.spotify.com/playlist/…,
// open.spotify.com/socialsession/… for Jams, and spotify.link short links).
// Only these are accepted, so a host can't push arbitrary links to players.
const SHARE_HOSTS = new Set(["open.spotify.com", "spotify.link", "spotify.app.link"]);

/** Returns a normalized Spotify share link, or null if it isn't one. */
export function cleanSpotifyShareUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const match = /https?:\/\/\S+/i.exec(input.trim()); // share text can include words around the link
  if (!match || match[0].length > 500) return null;
  try {
    const url = new URL(match[0]);
    if (!SHARE_HOSTS.has(url.hostname.toLowerCase())) return null;
    url.protocol = "https:";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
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
    const ids = allTrackIds(line);
    if (ids.length > 1) {
      // Several links on one line (e.g. separated by spaces): links only.
      tracks.push(...ids.map((spotifyId) => ({ spotifyId })));
      continue;
    }
    const spotifyId = ids[0];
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
  return compact(tracks);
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

/**
 * A CSV with a header row, such as an Exportify export ("Track URI",
 * "Track Name", "Artist Name(s)") or any sheet with uri/title/artist columns.
 */
export function parseCsvTracks(text: string): Track[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.toLowerCase().trim());
  const find = (...patterns: RegExp[]) => header.findIndex((h) => patterns.some((p) => p.test(h)));
  const uriCol = find(/track uri/, /spotify uri/, /^uri$/, /link|url/);
  const titleCol = find(/track name/, /^title$/, /^song/, /^track$/, /^name$/);
  const artistCol = find(/artist name/, /^artists?$/);
  if (uriCol < 0 && titleCol < 0) return [];
  const tracks = rows.slice(1).map((row) => {
    const uri = uriCol >= 0 ? row[uriCol] ?? "" : "";
    // Exportify separates several artists with commas; keep the first for a cleaner reveal.
    const artist = artistCol >= 0 ? (row[artistCol] ?? "").split(/,(?!\s)/)[0] : undefined;
    return cleanTrack({ spotifyId: parseSpotifyTrackId(uri), title: titleCol >= 0 ? row[titleCol] : undefined, artist });
  });
  return compact(tracks);
}

/** Minimal RFC 4180 CSV reader (quotes, escaped quotes, newlines in quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  return rows;
}

/** Reads a file the user picked: a Spotify data export (.json) or a playlist CSV. */
export function parseImportFile(fileName: string, text: string): ImportedPlaylist[] {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Imported";
  if (/\.json$/i.test(fileName) || /^\s*[[{]/.test(text)) {
    try {
      return parseSpotifyExport(JSON.parse(text));
    } catch {
      return [];
    }
  }
  const tracks = parseCsvTracks(text);
  if (tracks.length) return [{ name: base, tracks }];
  const pasted = parsePastedTracks(text);
  return pasted.length ? [{ name: base, tracks: pasted }] : [];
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
