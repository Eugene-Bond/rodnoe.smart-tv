import { useEffect, useSyncExternalStore } from "react";
import { HOUR } from "../../../packages/provider-core";
import { androidAccess, type SavedPin } from "./native";

const unlockDuration = 3 * HOUR;
const preferenceKey = "rodnoe.pinMemory";

export type PinStatus = { enabled: boolean; expiresAt?: number };
const defaultStatus: PinStatus = { enabled: true };
const noSubscription = () => () => undefined;
const getDefaultStatus = () => defaultStatus;

function readPreference() {
  try {
    return localStorage.getItem(preferenceKey) !== "off";
  } catch {
    return true;
  }
}

function isActive(saved?: SavedPin): saved is Required<SavedPin> {
  if (!saved?.pin || !saved.pinExpiresAt) return false;
  const remaining = saved.pinExpiresAt - Date.now();
  return remaining > 0 && remaining <= unlockDuration;
}

export type PinMemory = ReturnType<typeof createPinMemory>;

export function createPinMemory(username?: string, initial?: SavedPin) {
  const listeners = new Set<() => void>();
  let enabled = readPreference();
  let saved = enabled && isActive(initial) ? initial : undefined;
  let status: PinStatus = { enabled, expiresAt: saved?.pinExpiresAt };
  const publish = () => {
    status = { enabled, expiresAt: saved?.pinExpiresAt };
    for (const listener of listeners) listener();
  };
  const forget = async () => {
    saved = undefined;
    publish();
    if (username) await androidAccess.savePin(username);
  };
  return {
    getStatus: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => (isActive(saved) ? saved : undefined),
    remember(pin: string) {
      if (!enabled) return false;
      saved = { pin, pinExpiresAt: Date.now() + unlockDuration };
      publish();
      if (username)
        void androidAccess.savePin(username, saved).catch(() => undefined);
      return true;
    },
    forget,
    expire() {
      if (saved && !isActive(saved)) void forget().catch(() => undefined);
    },
    async setEnabled(next: boolean) {
      enabled = next;
      try {
        localStorage.setItem(preferenceKey, enabled ? "on" : "off");
      } catch {
        /* Apply the preference for this sign-in. */
      }
      if (enabled) publish();
      else await forget();
    },
  };
}

export function usePinStatus(memory?: PinMemory) {
  const status = useSyncExternalStore(
    memory?.subscribe ?? noSubscription,
    memory?.getStatus ?? getDefaultStatus,
  );
  useEffect(() => {
    if (!memory || !status.expiresAt) return;
    const timer = setTimeout(memory.expire, status.expiresAt - Date.now());
    document.addEventListener("visibilitychange", memory.expire);
    window.addEventListener("focus", memory.expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", memory.expire);
      window.removeEventListener("focus", memory.expire);
    };
  }, [memory, status.expiresAt]);
  return status;
}
