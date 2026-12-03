import type { BlendStats, Rng, Track } from "./game";
import { shuffledIndexes } from "./game";

export interface BlendInput {
  /** Shown on the reveal ("From Ola's list"). */
  name: string;
  tracks: Track[];
}

export interface BlendOptions {
  size: number;
  /** Only songs that are on at least two lists. */
  commonOnly: boolean;
}

/** Identifies "the same song" across lists: the Spotify id, else a normalized artist + title. */
export function trackKey(track: Track): string {
  if (track.spotifyId) return `id:${track.spotifyId}`;
  const norm = (s?: string) =>
    (s ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      // "Song - Remastered 2011", "Song (feat. X)" count as the same song.
      .replace(/\s+-\s+.*$|\s*[([].*?[)\]]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `name:${norm(track.artist)}|${norm(track.title)}`;
}

interface Entry {
  track: Track;
  owners: number[];
}

function collect(inputs: BlendInput[]): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  inputs.forEach((input, owner) => {
    for (const track of input.tracks) {
      const key = trackKey(track);
      const entry = entries.get(key);
      if (!entry) {
        entries.set(key, { track, owners: [owner] });
      } else {
        if (!entry.owners.includes(owner)) entry.owners.push(owner);
        // Prefer the copy that can link straight to the song, then the one with a name.
        if (!entry.track.spotifyId && track.spotifyId) entry.track = { ...track, title: track.title ?? entry.track.title, artist: track.artist ?? entry.track.artist };
        else if (!entry.track.title && track.title) entry.track = { ...entry.track, title: track.title, artist: track.artist };
      }
    }
  });
  return entries;
}

export function blendStats(inputs: BlendInput[]): BlendStats {
  const entries = [...collect(inputs).values()];
  return { shared: entries.filter((e) => e.owners.length > 1).length, total: entries.length };
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  return shuffledIndexes(items.length, rng).map((i) => items[i]);
}

/**
 * A cross-section of everyone's lists, like Spotify's Blend:
 * 1. songs on several lists come first (most lists first);
 * 2. then each player's remaining songs are taken in turns, so every list
 *    gets an equal share however long it is.
 * The result is in pick order; the room shuffles it when it becomes the deck.
 */
export function buildBlend(inputs: BlendInput[], options: BlendOptions, rng: Rng): Track[] {
  const size = Math.max(1, Math.floor(options.size));
  const entries = collect(inputs);
  const withFrom = (e: Entry): Track => ({ ...e.track, from: e.owners.map((o) => inputs[o].name) });

  const shared = shuffle(
    [...entries.values()].filter((e) => e.owners.length > 1),
    rng,
  ).sort((a, b) => b.owners.length - a.owners.length);
  const picked = shared.slice(0, size);
  if (options.commonOnly || picked.length >= size) return picked.map(withFrom);

  const taken = new Set(picked);
  const perOwner = inputs.map((_, owner) =>
    shuffle(
      [...entries.values()].filter((e) => e.owners.length === 1 && e.owners[0] === owner),
      rng,
    ),
  );
  // Start the turns with a random player so nobody's list always leads.
  const start = Math.floor(rng() * Math.max(1, inputs.length));
  for (let round = 0; picked.length < size; round++) {
    let addedThisRound = false;
    for (let i = 0; i < perOwner.length && picked.length < size; i++) {
      const list = perOwner[(start + i) % perOwner.length];
      const entry = list[round];
      if (!entry || taken.has(entry)) continue;
      taken.add(entry);
      picked.push(entry);
      addedThisRound = true;
    }
    if (!addedThisRound) break;
  }
  return picked.map(withFrom);
}
