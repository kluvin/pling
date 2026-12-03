import { useEffect, useState } from "react";
import type { Mode } from "../shared/game";
import { isValidRoomCode, normalizeRoomCode } from "../shared/names";
import { Home } from "./Home";
import { Room } from "./Room";

type Route = { page: "home" } | { page: "room"; code: string; mode: Mode | null };

function parseRoute(): Route {
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  // "/r/CODE" today; "/vs/CODE" and "/ffa/CODE" from the old Elixir app.
  const match = /^\/(r|vs|ffa)\/([^/]+)\/?$/.exec(pathname);
  if (match) {
    const code = normalizeRoomCode(decodeURIComponent(match[2]));
    const modeParam = match[1] === "r" ? params.get("mode") : match[1];
    const mode = modeParam === "vs" || modeParam === "ffa" ? modeParam : null;
    if (isValidRoomCode(code)) return { page: "room", code, mode };
  }
  return { page: "home" };
}

export function navigate(path: string) {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function App() {
  const [route, setRoute] = useState(parseRoute);
  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  if (route.page === "room") return <Room key={route.code} code={route.code} mode={route.mode} />;
  return <Home />;
}
