import { describe, expect, it } from "vitest";
import { cleanTrack, parsePastedTracks, parseSpotifyExport, parseSpotifyTrackId, trackUrl } from "../src/shared/spotify";

const ID = "3SFXsFpeGmBTtQvKiwYMDA";

describe("spotify links", () => {
  it("reads track ids from links and URIs", () => {
    expect(parseSpotifyTrackId(`https://open.spotify.com/track/${ID}?si=abc`)).toBe(ID);
    expect(parseSpotifyTrackId(`https://open.spotify.com/intl-de/track/${ID}`)).toBe(ID);
    expect(parseSpotifyTrackId(`spotify:track:${ID}`)).toBe(ID);
    expect(parseSpotifyTrackId(`https://open.spotify.com/playlist/${ID}`)).toBeUndefined();
  });

  it("links to the track, or to a search when there is no id", () => {
    expect(trackUrl({ spotifyId: ID })).toBe(`https://open.spotify.com/track/${ID}`);
    expect(trackUrl({ artist: "a-ha", title: "Take On Me" })).toBe("https://open.spotify.com/search/a-ha%20Take%20On%20Me");
    expect(trackUrl({})).toBeNull();
  });

  it("rejects junk tracks from clients", () => {
    expect(cleanTrack({ spotifyId: "nope" })).toBeNull();
    expect(cleanTrack("hello")).toBeNull();
    expect(cleanTrack({ title: "x".repeat(500) })?.title).toHaveLength(200);
  });
});

describe("pasted track lists", () => {
  it("accepts links, links with names, and 'Artist - Title' lines", () => {
    const tracks = parsePastedTracks(
      [`https://open.spotify.com/track/${ID}?si=x`, `spotify:track:${ID} | Queen - Bohemian Rhapsody`, "", "ABBA - Dancing Queen", "Just a title"].join(
        "\n",
      ),
    );
    expect(tracks).toEqual([
      { spotifyId: ID, title: undefined, artist: undefined },
      { spotifyId: ID, artist: "Queen", title: "Bohemian Rhapsody" },
      { spotifyId: undefined, artist: "ABBA", title: "Dancing Queen" },
      { spotifyId: undefined, artist: undefined, title: "Just a title" },
    ]);
  });
});

describe("Spotify data export", () => {
  it("reads playlist files", () => {
    const playlists = parseSpotifyExport({
      playlists: [
        {
          name: "Party",
          items: [
            { track: { trackName: "Take On Me", artistName: "a-ha", trackUri: `spotify:track:${ID}` } },
            { track: { trackName: "Take On Me", artistName: "a-ha", trackUri: `spotify:track:${ID}` } },
            { episode: { name: "A podcast" } },
          ],
        },
        { name: "Empty", items: [] },
      ],
    });
    expect(playlists).toEqual([{ name: "Party", tracks: [{ title: "Take On Me", artist: "a-ha", spotifyId: ID }] }]);
  });

  it("reads the library file", () => {
    const playlists = parseSpotifyExport({ tracks: [{ artist: "ABBA", album: "Arrival", track: "Dancing Queen", uri: `spotify:track:${ID}` }] });
    expect(playlists).toEqual([{ name: "Liked songs", tracks: [{ title: "Dancing Queen", artist: "ABBA", spotifyId: ID }] }]);
  });

  it("ignores files it doesn't understand", () => {
    expect(parseSpotifyExport({ userdata: true })).toEqual([]);
    expect(parseSpotifyExport(null)).toEqual([]);
  });
});
