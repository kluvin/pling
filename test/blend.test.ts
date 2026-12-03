import { describe, expect, it } from "vitest";
import { blendStats, buildBlend, trackKey, type BlendInput } from "../src/shared/blend";
import type { Track } from "../src/shared/game";

const rng = () => {
  let i = 0;
  return () => ((i++ * 0.618) % 1);
};
const songs = (prefix: string, n: number): Track[] => Array.from({ length: n }, (_, i) => ({ artist: prefix, title: `${prefix} ${i}` }));
const titles = (tracks: Track[]) => tracks.map((t) => t.title);

describe("trackKey", () => {
  it("matches the same song across sources", () => {
    expect(trackKey({ artist: "Queen", title: "Bohemian Rhapsody - Remastered 2011" })).toBe(trackKey({ artist: "queen", title: "Bohemian Rhapsody" }));
    expect(trackKey({ artist: "Röyksopp", title: "Eple" })).toBe(trackKey({ artist: "Royksopp", title: "Eple (feat. Nobody)" }));
    expect(trackKey({ spotifyId: "a".repeat(22), title: "X" })).toBe(trackKey({ spotifyId: "a".repeat(22) }));
  });
});

describe("buildBlend", () => {
  const common: Track = { artist: "a-ha", title: "Take On Me" };
  const commonToAll: Track = { artist: "ABBA", title: "Dancing Queen" };
  const ola: BlendInput = { name: "Ola", tracks: [common, commonToAll, ...songs("Ola", 20)] };
  const kari: BlendInput = { name: "Kari", tracks: [common, commonToAll, ...songs("Kari", 3)] };
  const per: BlendInput = { name: "Per", tracks: [commonToAll, ...songs("Per", 20)] };

  it("puts songs that are on the most lists first, and credits everyone who had them", () => {
    const blend = buildBlend([ola, kari, per], { size: 10, commonOnly: false }, rng());
    expect(blend[0]).toMatchObject({ title: "Dancing Queen", from: ["Ola", "Kari", "Per"] });
    expect(blend[1]).toMatchObject({ title: "Take On Me", from: ["Ola", "Kari"] });
  });

  it("gives each list an equal share after the shared songs, even when lists differ in length", () => {
    const blend = buildBlend([ola, kari, per], { size: 11, commonOnly: false }, rng());
    const rest = blend.slice(2);
    const count = (who: string) => rest.filter((t) => t.from?.[0] === who).length;
    expect(count("Kari")).toBe(3);
    expect(count("Ola")).toBe(3);
    expect(count("Per")).toBe(3);
  });

  it("uses up short lists and keeps filling from the others", () => {
    const blend = buildBlend([ola, kari], { size: 100, commonOnly: false }, rng());
    expect(blend).toHaveLength(2 + 20 + 3);
    expect(new Set(titles(blend)).size).toBe(blend.length);
  });

  it("can keep only songs in common", () => {
    expect(titles(buildBlend([ola, kari, per], { size: 50, commonOnly: true }, rng()))).toEqual(["Dancing Queen", "Take On Me"]);
    expect(buildBlend([{ name: "A", tracks: songs("A", 3) }, { name: "B", tracks: songs("B", 3) }], { size: 50, commonOnly: true }, rng())).toEqual([]);
  });

  it("works with a single list, and ignores duplicates within a list", () => {
    const blend = buildBlend([{ name: "Solo", tracks: [...songs("S", 5), ...songs("S", 5)] }], { size: 50, commonOnly: false }, rng());
    expect(blend).toHaveLength(5);
  });

  it("prefers a copy that links straight to the song", () => {
    const id = "b".repeat(22);
    const blend = buildBlend(
      [
        { name: "A", tracks: [{ artist: "Toto", title: "Africa" }] },
        { name: "B", tracks: [{ artist: "Toto", title: "Africa", spotifyId: id }] },
      ],
      { size: 5, commonOnly: false },
      rng(),
    );
    // Different keys (one has an id), so both are kept; each still has a playable link.
    expect(blend.every((t) => t.title === "Africa")).toBe(true);
    const merged = buildBlend(
      [
        { name: "A", tracks: [{ spotifyId: id }] },
        { name: "B", tracks: [{ spotifyId: id, artist: "Toto", title: "Africa" }] },
      ],
      { size: 5, commonOnly: false },
      rng(),
    );
    expect(merged).toEqual([{ spotifyId: id, artist: "Toto", title: "Africa", from: ["A", "B"] }]);
  });

  it("reports shared and total counts", () => {
    expect(blendStats([ola, kari, per])).toEqual({ shared: 2, total: 2 + 20 + 3 + 20 });
  });
});
