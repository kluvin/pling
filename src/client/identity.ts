import { randomName } from "../shared/names";

// A stable id per browser, so refreshing or reconnecting keeps your seat,
// score and host role. Stored locally only.

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or storage blocked: the id just won't survive a reload.
  }
}

let cachedId: string | null = null;

export function playerId(): string {
  if (cachedId) return cachedId;
  cachedId = read("pling.playerId");
  if (!cachedId || !/^[A-Za-z0-9_-]{8,64}$/.test(cachedId)) {
    cachedId = crypto.randomUUID().replace(/-/g, "");
    write("pling.playerId", cachedId);
  }
  return cachedId;
}

export function savedName(): string {
  let name = read("pling.name");
  if (!name) {
    name = randomName();
    write("pling.name", name);
  }
  return name;
}

export function saveName(name: string) {
  write("pling.name", name);
}
