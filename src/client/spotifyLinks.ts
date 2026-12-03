import type { SpotifyLinkKind } from "../shared/game";
import { m } from "./i18n";

interface LinkKindText {
  name: string;
  short: string;
  how: string[];
  join: string;
  hostTip: string;
  use: string;
  open: string;
}

/** Text for each kind of Spotify link a host can share with the room, in the current language. */
export function linkKind(kind: SpotifyLinkKind): LinkKindText {
  switch (kind) {
    case "blend":
      return {
        name: m.blend_name(),
        short: m.blend_short(),
        how: [m.blend_how_1(), m.blend_how_2(), m.blend_how_3()],
        join: m.blend_join(),
        hostTip: m.blend_host_tip(),
        use: m.blend_use(),
        open: m.blend_open(),
      };
    case "collab":
      return {
        name: m.collab_name(),
        short: m.collab_short(),
        how: [m.collab_how_1(), m.collab_how_2(), m.collab_how_3()],
        join: m.collab_join(),
        hostTip: m.collab_host_tip(),
        use: m.collab_use(),
        open: m.collab_open(),
      };
    case "jam":
      return {
        name: m.jam_name(),
        short: m.jam_short(),
        how: [m.jam_how_1(), m.jam_how_2(), m.jam_how_3()],
        join: m.jam_join(),
        hostTip: m.jam_host_tip(),
        use: m.jam_use(),
        open: m.jam_open(),
      };
  }
}
