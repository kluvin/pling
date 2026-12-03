import { describe, expect, it } from "vitest";
import {
  apply,
  createRoom,
  ensurePlayer,
  GameError,
  HOST_GRACE_MS,
  isExpired,
  nextWakeup,
  ROOM_TTL_MS,
  setDeck,
  syncPresence,
  tick,
  type ClientMessage,
  type Mode,
  type RoomState,
} from "../src/shared/game";
import { viewFor } from "../src/shared/view";

const T0 = 1_000_000;
const seq = () => {
  let i = 0;
  return () => ((i++ * 0.37) % 1);
};

function room(mode: Mode = "vs", size = 5): RoomState {
  return createRoom("TEST", mode, size ? { id: "d", name: "Deck", size } : null, T0, seq());
}

/** Adds players and marks them online, like the server does on connect. */
function join(state: RoomState, ids: string[], now = T0): RoomState {
  for (const [i, id] of ids.entries()) state = ensurePlayer(state, id, `P${id}`, now + i);
  return syncPresence(state, Object.fromEntries(ids.map((id) => [id, 1])), now);
}

function act(state: RoomState, who: string, msg: ClientMessage, now = T0) {
  return apply(state, who, msg, now, seq());
}

/** Host "host", red player "r", blue player "b", round started at T0. */
function playingVs(): RoomState {
  let s = join(room("vs"), ["host", "r", "b"]);
  s = act(s, "r", { t: "seat", seat: "red" }).state;
  s = act(s, "b", { t: "seat", seat: "blue" }).state;
  return act(s, "host", { t: "start" }).state;
}

describe("bug 1: round timers", () => {
  it("has exactly one wakeup, at the round end, however many rounds are played", () => {
    let s = playingVs(); // started at T0
    for (let round = 0; round < 5; round++) {
      const startedAt = T0 + round * 100_000;
      if (round > 0) s = act(s, "host", { t: "start" }, startedAt).state;
      expect(s.round.phase).toBe("playing");
      expect(nextWakeup(s)).toBe(startedAt + 30_000);
      s = act(s, "host", { t: "skip" }, startedAt + 1_000).state;
      expect(nextWakeup(s)).toBeNull();
    }
  });

  it("times the round out once, and tick is idempotent", () => {
    const s = playingVs();
    const end = T0 + 30_000;
    expect(tick(s, end - 1).round.phase).toBe("playing");
    const over = tick(s, end);
    expect(over.round).toEqual({ phase: "over", outcome: "timeout" });
    expect(tick(tick(over, end + 5_000), end + 10_000)).toEqual(over);
    expect(nextWakeup(over)).toBeNull();
  });

  it("restores only the remaining listening time after a wrong answer", () => {
    let s = playingVs();
    s = act(s, "r", { t: "buzz" }, T0 + 10_000).state;
    expect(nextWakeup(s)).toBeNull(); // no timer runs while someone answers
    s = act(s, "host", { t: "judge", correct: false }, T0 + 20_000).state;
    expect(s.round).toMatchObject({ phase: "playing", endsAt: T0 + 40_000, lockedOut: ["red"] });
  });

  it("rejects buzzes that arrive after the round ended", () => {
    const s = playingVs();
    expect(() => act(s, "r", { t: "buzz" }, T0 + 30_001)).toThrow(GameError);
  });
});

describe("bugs 2 and 3: presence and room lifecycle", () => {
  it("derives presence from live connections, including several tabs per player", () => {
    let s = join(room(), ["a", "b"]);
    s = syncPresence(s, { a: 2, b: 1 }, T0);
    s = syncPresence(s, { a: 1 }, T0); // one of a's tabs and b closed
    expect(s.players.a.online).toBe(true);
    expect(s.players.b.online).toBe(false);
    expect(s.emptySince).toBeNull();
  });

  it("keeps scores when a lone player refreshes", () => {
    let s = join(room("ffa"), ["solo"]);
    s = act(s, "solo", { t: "score", key: "solo", delta: 1 }).state;
    s = syncPresence(s, {}, T0 + 1); // page unloads
    s = syncPresence(s, { solo: 1 }, T0 + 500); // page reloads
    expect(s.scores.solo).toBe(1);
    expect(s.hostId).toBe("solo");
    expect(s.hostLeftAt).toBeNull();
  });

  it("only expires a room after it has been empty for the full TTL", () => {
    let s = join(room(), ["a"]);
    s = syncPresence(s, {}, T0 + 1);
    expect(nextWakeup(s)).toBe(T0 + 1 + ROOM_TTL_MS);
    expect(isExpired(s, T0 + ROOM_TTL_MS)).toBe(false);
    expect(isExpired(s, T0 + 1 + ROOM_TTL_MS)).toBe(true);
    s = syncPresence(s, { a: 1 }, T0 + 1000);
    expect(isExpired(s, T0 + 10 * ROOM_TTL_MS)).toBe(false);
  });
});

describe("bug 4: one event per buzz", () => {
  it("emits a single buzz event and locks the round", () => {
    const s = playingVs();
    const first = act(s, "r", { t: "buzz" }, T0 + 1000);
    expect(first.events).toEqual([{ t: "buzz", playerId: "r", name: "Pr", key: "red" }]);
    expect(() => act(first.state, "b", { t: "buzz" }, T0 + 1001)).toThrow("Nothing to buzz for");
  });
});

describe("bugs 5 and 6: decks and track queue", () => {
  it("starts on the deck's first shuffled track without skipping it", () => {
    const s = room("vs", 3);
    expect(s.trackIndex).not.toBeNull();
    expect([s.trackIndex, ...s.queue].sort()).toEqual([0, 1, 2]);
  });

  it("plays every track once before reshuffling, and never repeats back to back", () => {
    let s = join(room("vs", 4), ["host"]);
    const seen: number[] = [s.trackIndex!];
    for (let i = 0; i < 11; i++) {
      s = act(s, "host", { t: "next" }).state;
      seen.push(s.trackIndex!);
    }
    expect(seen.slice(0, 4).sort()).toEqual([0, 1, 2, 3]);
    expect(seen.slice(4, 8).sort()).toEqual([0, 1, 2, 3]);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });

  it("handles a one-track deck, an empty deck and own-music mode without crashing", () => {
    let one = join(room("vs", 1), ["host"]);
    one = act(one, "host", { t: "next" }).state;
    expect(one.trackIndex).toBe(0);

    const empty = setDeck(join(room(), ["host"]), { id: "x", name: "Empty", size: 0 }, seq());
    expect(empty.deck).toBeNull();
    expect(empty.trackIndex).toBeNull();

    let own = join(room("vs", 0), ["host"]);
    own = act(own, "host", { t: "start" }).state;
    own = act(own, "host", { t: "skip" }).state;
    own = act(own, "host", { t: "start" }).state; // starting from "over" advances the round
    expect(own.round.phase).toBe("playing");
    expect(own.roundNo).toBe(2);
  });

  it("hides the track from players until it is revealed", () => {
    const deck = { id: "d", name: "Deck", tracks: [{ artist: "A", title: "Song" }] };
    let s = join(createRoom("TEST", "vs", { id: "d", name: "Deck", size: 1 }, T0, seq()), ["host", "p"]);
    expect(viewFor(s, deck, "host").track?.title).toBe("Song");
    expect(viewFor(s, deck, "p").track).toBeNull();
    s = act(s, "host", { t: "reveal", revealed: true }).state;
    expect(viewFor(s, deck, "p").track?.title).toBe("Song");
  });
});

describe("bug 7: host handoff", () => {
  it("makes the first player host, and promotes someone after the host is gone for the grace period", () => {
    let s = join(room(), ["host", "p1", "p2"]);
    expect(s.hostId).toBe("host");
    s = syncPresence(s, { p1: 1, p2: 1 }, T0 + 1000);
    expect(s.hostLeftAt).toBe(T0 + 1000);
    expect(nextWakeup(s)).toBe(T0 + 1000 + HOST_GRACE_MS);
    expect(tick(s, T0 + 1000 + HOST_GRACE_MS - 1).hostId).toBe("host");
    expect(tick(s, T0 + 1000 + HOST_GRACE_MS).hostId).toBe("p1");
  });

  it("lets a player take over straight away when the host is offline, but not when online", () => {
    let s = join(room(), ["host", "p1"]);
    expect(() => act(s, "p1", { t: "claimHost" })).toThrow("still here");
    s = syncPresence(s, { p1: 1 }, T0 + 1);
    s = act(s, "p1", { t: "claimHost" }, T0 + 2).state;
    expect(s.hostId).toBe("p1");
    expect(s.hostLeftAt).toBeNull();
  });

  it("does not hand over when the host just refreshes", () => {
    let s = join(room(), ["host", "p1"]);
    s = syncPresence(s, { p1: 1 }, T0 + 1);
    s = syncPresence(s, { host: 1, p1: 1 }, T0 + 800);
    expect(tick(s, T0 + 10 * HOST_GRACE_MS).hostId).toBe("host");
  });
});

describe("game rules", () => {
  it("scores the buzzing team on a correct answer", () => {
    let s = playingVs();
    s = act(s, "b", { t: "buzz" }, T0 + 5_000).state;
    s = act(s, "host", { t: "judge", correct: true }, T0 + 6_000).state;
    expect(s.scores).toEqual({ red: 0, blue: 1 });
    expect(s.round).toEqual({ phase: "over", outcome: "correct", key: "blue" });
    expect(s.revealed).toBe(true);
  });

  it("ends the round when both teams have answered wrong", () => {
    let s = playingVs();
    s = act(s, "r", { t: "buzz" }, T0 + 1_000).state;
    s = act(s, "host", { t: "judge", correct: false }, T0 + 2_000).state;
    expect(() => act(s, "r", { t: "buzz" }, T0 + 3_000)).toThrow("Locked out");
    s = act(s, "b", { t: "buzz" }, T0 + 3_000).state;
    s = act(s, "host", { t: "judge", correct: false }, T0 + 4_000).state;
    expect(s.round).toEqual({ phase: "over", outcome: "timeout" });
  });

  it("lets a shared device buzz for either team", () => {
    let s = join(room("vs"), ["host", "table"]);
    s = act(s, "table", { t: "seat", seat: "shared" }).state;
    s = act(s, "host", { t: "start" }).state;
    expect(() => act(s, "table", { t: "buzz" })).toThrow("Pick a team");
    expect(act(s, "table", { t: "buzz", team: "blue" }).state.round).toMatchObject({ key: "blue" });
  });

  it("scores individuals in free-for-all", () => {
    let s = join(room("ffa"), ["host", "a", "b"]);
    s = act(s, "host", { t: "start" }).state;
    s = act(s, "a", { t: "buzz" }, T0 + 100).state;
    s = act(s, "host", { t: "judge", correct: true }, T0 + 200).state;
    expect(s.scores).toEqual({ host: 0, a: 1, b: 0 });
  });

  it("keeps host-only actions for the host, and stops the host buzzing", () => {
    const s = playingVs();
    expect(() => act(s, "r", { t: "next" })).toThrow("Only the host");
    expect(() => act(s, "r", { t: "score", key: "red", delta: 5 })).toThrow("Only the host");
    expect(() => act(s, "host", { t: "buzz" })).toThrow("host can't buzz");
  });

  it("validates names, settings and score keys", () => {
    let s = join(room(), ["host"]);
    expect(() => act(s, "host", { t: "rename", name: "   " })).toThrow("empty");
    s = act(s, "host", { t: "rename", name: "x".repeat(100) }).state;
    expect(s.players.host.name).toHaveLength(24);
    s = act(s, "host", { t: "settings", roundSeconds: 9999, answerSeconds: 0 }).state;
    expect(s.settings).toEqual({ roundSeconds: 120, answerSeconds: 3 });
    expect(() => act(s, "host", { t: "score", key: "green", delta: 1 })).toThrow("Unknown team");
    expect(act(s, "host", { t: "score", key: "red", delta: 50 }).state.scores.red).toBe(1);
  });

  it("resets scores when switching mode", () => {
    let s = join(room("vs"), ["host", "a"]);
    s = act(s, "host", { t: "score", key: "red", delta: 1 }).state;
    s = act(s, "host", { t: "mode", mode: "ffa" }).state;
    expect(s.scores).toEqual({ host: 0, a: 0 });
  });
});

describe("blend bookkeeping", () => {
  it("marks a blend as outdated when someone adds or removes a list", async () => {
    const { setContribution } = await import("../src/shared/game");
    let s = join(room(), ["host", "p"]);
    s = setContribution(s, "p", { playlist: "Mine", size: 10 }, { shared: 0, total: 10 });
    s = { ...setDeck(s, { id: "blend", name: "Blend", size: 10 }, seq()), blendVersion: s.contribVersion };
    expect(viewFor(s, null, "host").blendOutdated).toBe(false);
    s = setContribution(s, "host", { playlist: "Host's", size: 5 }, { shared: 1, total: 14 });
    expect(viewFor(s, null, "host").blendOutdated).toBe(true);
    expect(viewFor(s, null, "p").contributions.map((c) => c.playerName)).toEqual(["Pp", "Phost"]);
    // Choosing another deck clears the blend marker.
    s = setDeck(s, { id: "d", name: "Deck", size: 3 }, seq());
    expect(viewFor(s, null, "host").blendOutdated).toBe(false);
  });

  it("leaves music messages to the server", () => {
    const s = join(room(), ["host"]);
    expect(() => act(s, "host", { t: "withdraw" })).toThrow("handled by the server");
  });
});

describe("Spotify links (Blend, collaborative playlist, Jam)", () => {
  it("switches to own-music rounds and shows the link to everyone", async () => {
    const { setSpotifyLink } = await import("../src/shared/game");
    let s = join(room(), ["host", "p"]);
    s = setSpotifyLink(s, { kind: "jam", url: "https://open.spotify.com/socialsession/abc" }, seq());
    expect(s.deck).toBeNull();
    expect(viewFor(s, null, "p").spotifyLink).toEqual({ kind: "jam", url: "https://open.spotify.com/socialsession/abc" });
    // Own-music rounds still work.
    s = act(s, "host", { t: "start" }).state;
    expect(s.round.phase).toBe("playing");
  });

  it("is cleared when the host picks a deck or plain own music", async () => {
    const { setSpotifyLink } = await import("../src/shared/game");
    let s = setSpotifyLink(join(room(), ["host"]), { kind: "blend", url: "https://open.spotify.com/playlist/x" }, seq());
    expect(setDeck(s, { id: "d", name: "Deck", size: 3 }, seq()).spotifyLink).toBeNull();
    expect(setDeck(s, null, seq()).spotifyLink).toBeNull();
  });

  it("is host-only and handled by the server", async () => {
    const { isHostOnly } = await import("../src/shared/game");
    const msg: ClientMessage = { t: "spotifyLink", kind: "collab", url: "https://open.spotify.com/playlist/x" };
    expect(isHostOnly(msg)).toBe(true);
    expect(() => act(join(room(), ["host"]), "host", msg)).toThrow("handled by the server");
  });
});
