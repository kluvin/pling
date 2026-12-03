import type { SpotifyLinkKind } from "../shared/game";

/** Copy for each kind of Spotify link a host can share with the room. */
export const LINK_KINDS: Record<
  SpotifyLinkKind,
  { name: string; short: string; how: string[]; join: string; hostTip: string }
> = {
  blend: {
    name: "Spotify Blend",
    short: "Spotify mixes the taste of up to 10 people into one playlist.",
    how: [
      "In Spotify, tap Search → Blend (or + → Blend) and invite people.",
      "Open the Blend, tap ⋯ → Share → Copy link, and paste it here.",
      "Players get a button to join the Blend from their phones.",
    ],
    join: "Join the Spotify Blend",
    hostTip: "Play the Blend on shuffle. Skip to the next song in Spotify, then start the round.",
  },
  collab: {
    name: "Collaborative playlist",
    short: "Everyone adds songs from their own phone.",
    how: [
      "In Spotify, make a playlist, tap the add-person icon and copy the invite link.",
      "Paste the link here.",
      "Players get a button to open the playlist and add their songs.",
    ],
    join: "Add songs to the playlist",
    hostTip: "Play the playlist on shuffle. Skip to the next song in Spotify, then start the round.",
  },
  jam: {
    name: "Spotify Jam",
    short: "A shared live queue for up to 32 people. Only the host needs Premium.",
    how: [
      "In Spotify, start playing something, tap the devices icon → Start a Jam.",
      "Tap Invite → Share link → Copy link, and paste it here.",
      "Players get a button to join the Jam and queue songs from their phones.",
    ],
    join: "Join the Jam",
    hostTip: "Players queue songs in the Jam. Skip to the next song in Spotify, then start the round.",
  },
};
