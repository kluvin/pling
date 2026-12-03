import { describe, expect, it } from "vitest";
import { cleanSpotifyShareUrl, cleanTrack, parseCsvTracks, parseImportFile, parsePastedTracks, parseSpotifyExport, parseSpotifyTrackId, trackUrl } from "../src/shared/spotify";

const ID = "3SFXsFpeGmBTtQvKiwYMDA";
const ID2 = "7ouMYWpwJ422jRcDASZB7P";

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
      [`https://open.spotify.com/track/${ID}?si=x`, `spotify:track:${ID2} | Queen - Bohemian Rhapsody`, "", "ABBA - Dancing Queen", "Just a title"].join(
        "\n",
      ),
    );
    expect(tracks).toEqual([
      { spotifyId: ID, title: undefined, artist: undefined },
      { spotifyId: ID2, artist: "Queen", title: "Bohemian Rhapsody" },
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

describe("more import formats", () => {
  it("reads several links on one line, and drops duplicates", () => {
    expect(parsePastedTracks(`spotify:track:${ID} spotify:track:${ID2}\nhttps://open.spotify.com/track/${ID}`)).toEqual([
      { spotifyId: ID },
      { spotifyId: ID2 },
    ]);
  });

  it("reads an Exportify CSV", () => {
    const csv = [
      '"Track URI","Track Name","Artist Name(s)","Album Name"',
      `"spotify:track:${ID}","Take On Me","a-ha","Hunting High and Low"`,
      `"spotify:track:${ID2}","Under Pressure","Queen,David Bowie","Hot Space"`,
      `"spotify:track:${ID2}","Under Pressure","Queen,David Bowie","Hot Space"`,
    ].join("\r\n");
    expect(parseCsvTracks(csv)).toEqual([
      { spotifyId: ID, title: "Take On Me", artist: "a-ha" },
      { spotifyId: ID2, title: "Under Pressure", artist: "Queen" },
    ]);
  });

  it("reads a plain spreadsheet CSV with quotes and commas", () => {
    expect(parseCsvTracks('Artist,Title\nABBA,"Waterloo"\n"Earth, Wind & Fire","September"\n')).toEqual([
      { spotifyId: undefined, title: "Waterloo", artist: "ABBA" },
      { spotifyId: undefined, title: "September", artist: "Earth, Wind & Fire" },
    ]);
  });

  it("picks the right reader from the file", () => {
    expect(parseImportFile("Party_Mix.csv", `Track URI,Track Name\nspotify:track:${ID},X`)).toEqual([
      { name: "Party Mix", tracks: [{ spotifyId: ID, title: "X", artist: undefined }] },
    ]);
    expect(parseImportFile("YourLibrary.json", JSON.stringify({ tracks: [{ track: "Y", artist: "Z" }] }))[0].name).toBe("Liked songs");
    expect(parseImportFile("links.txt", `https://open.spotify.com/track/${ID}`)).toEqual([{ name: "links", tracks: [{ spotifyId: ID, title: undefined, artist: undefined }] }]);
    expect(parseImportFile("broken.json", "{nope")).toEqual([]);
  });
});

describe("Spotify share links", () => {
  it("accepts Spotify's own share links and strips text around them", () => {
    expect(cleanSpotifyShareUrl("https://open.spotify.com/playlist/37i9dQZF1EJ?si=abc&pt=1")).toBe(
      "https://open.spotify.com/playlist/37i9dQZF1EJ?si=abc&pt=1",
    );
    expect(cleanSpotifyShareUrl("Join my Jam on Spotify! https://spotify.link/AbCdEf")).toBe("https://spotify.link/AbCdEf");
    expect(cleanSpotifyShareUrl("http://open.spotify.com/socialsession/xyz#top")).toBe("https://open.spotify.com/socialsession/xyz");
  });

  it("rejects anything else", () => {
    expect(cleanSpotifyShareUrl("https://evil.example/open.spotify.com")).toBeNull();
    expect(cleanSpotifyShareUrl("https://open.spotify.com.evil.example/x")).toBeNull();
    expect(cleanSpotifyShareUrl("javascript:alert(1)")).toBeNull();
    expect(cleanSpotifyShareUrl("no link here")).toBeNull();
    expect(cleanSpotifyShareUrl(42)).toBeNull();
    expect(cleanSpotifyShareUrl(`https://open.spotify.com/${"a".repeat(600)}`)).toBeNull();
  });
});
