// Remembers the host's last blend choices so "Rebuild blend" uses the same ones.

export interface BlendChoice {
  size: number;
  commonOnly: boolean;
}

const KEY = "pling.blendOptions";
const DEFAULT: BlendChoice = { size: 50, commonOnly: false };

export function blendOptions(): BlendChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved.size === "number" && typeof saved.commonOnly === "boolean") return saved;
  } catch {
    // Storage blocked or corrupted: fall back to defaults.
  }
  return DEFAULT;
}

export function saveBlendOptions(choice: BlendChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Not worth surfacing.
  }
}
