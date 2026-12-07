import { useSyncExternalStore } from "react";

export const skins = ["cinema", "glass", "bold"] as const;
export type Skin = (typeof skins)[number];

const storageKey = "rodnoe.skin";
const listeners = new Set<() => void>();

function readStored(): Skin {
  try {
    const value = localStorage.getItem(storageKey);
    if (skins.includes(value as Skin)) return value as Skin;
  } catch {
    /* Storage can be unavailable; use the default skin. */
  }
  return "cinema";
}

let current: Skin = readStored();

/** Applies the saved skin to the document before the first render. */
export function applySkin(skin: Skin = current) {
  current = skin;
  document.documentElement.dataset.skin = skin;
}

export function getSkin() {
  return current;
}

export function setSkin(skin: Skin) {
  if (skin === current) return;
  applySkin(skin);
  try {
    localStorage.setItem(storageKey, skin);
  } catch {
    /* Keep the skin for this session only. */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSkin() {
  return useSyncExternalStore(subscribe, getSkin, getSkin);
}

const tvModes = [
  "webos",
  "webos-demo",
  "android",
  "android-demo",
  "firetv-test",
];

/** TV WebViews scale the whole interface with the viewport (10-foot UI). */
export function applyViewportScale(mode: string) {
  if (tvModes.includes(mode)) document.documentElement.classList.add("tv");
}
