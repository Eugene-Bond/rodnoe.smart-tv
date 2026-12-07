import {
  ProviderError,
  type Credentials,
  type PlaybackRequest,
  type Stream,
} from "../../../packages/provider-core";
import type { Transport } from "../../../packages/provider-rodnoe/transport";

type BridgeMessage = {
  id?: number;
  result?: unknown;
  error?: string;
  event?: string;
  position?: number;
  duration?: number;
};
type Bridge = {
  postMessage(message: string): void;
  onmessage: ((message: MessageEvent<string>) => void) | null;
};
const bridge = (window as Window & { RodnoeNative?: Bridge }).RodnoeNative;
const pending = new Map<number, (message: BridgeMessage) => void>();
let nextId = 0;

if (bridge)
  bridge.onmessage = ({ data }) => {
    try {
      const message = JSON.parse(data) as BridgeMessage;
      if (typeof message.id === "number") pending.get(message.id)?.(message);
      if (message.event)
        window.dispatchEvent(
          new CustomEvent(`rodnoe-${message.event}`, { detail: message }),
        );
    } catch {
      /* Discard unrecognized messages. */
    }
  };

export const isAndroidNative = Boolean(bridge);
export const isFireTvBuild = import.meta.env.MODE === "firetv";
export const isFireTvNative = isAndroidNative && isFireTvBuild;

function send(
  method: string,
  fields: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!bridge) {
      reject(new ProviderError("unsupported"));
      return;
    }
    if (signal?.aborted) {
      reject(new ProviderError("cancelled"));
      return;
    }
    const id = ++nextId;
    const finish = () => {
      pending.delete(id);
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      finish();
      bridge.postMessage(JSON.stringify({ method: "cancel", fields: { id } }));
      reject(new ProviderError("cancelled"));
    };
    const timer = setTimeout(() => {
      finish();
      reject(new ProviderError("timeout"));
    }, 14_000);
    signal?.addEventListener("abort", cancel, { once: true });
    pending.set(id, (message) => {
      finish();
      if (message.error)
        reject(
          new ProviderError(
            message.error === "rateLimit"
              ? "rateLimit"
              : message.error === "unsupported"
                ? "unsupported"
                : "network",
          ),
        );
      else resolve(message.result);
    });
    bridge.postMessage(JSON.stringify({ id, method, fields }));
  });
}

export const androidTransport: Transport = (command, fields, signal) =>
  send("provider", { command, fields }, signal);

type SavedAccess = Credentials & { pin?: string };

export const androidAccess = {
  read: () => send("readSavedAccess", {}) as Promise<SavedAccess | null>,
  saveAccount: (credentials: Credentials) =>
    send("saveAccount", credentials) as Promise<{ pin?: string }>,
  clear: () => send("clearSavedAccess", {}),
};

export const fireTvScreen = {
  readMargin: () => send("getScreenMargin", {}) as Promise<number>,
  setMargin: (margin: number) =>
    send("setScreenMargin", { margin }) as Promise<number>,
};

export const fireTvHttpApproval = {
  query: {
    queryKey: ["fireTvHttpVodApproval"] as const,
    queryFn: () => send("getHttpVodApproval", {}) as Promise<boolean>,
    staleTime: Infinity,
    networkMode: "always" as const,
  },
  save: (approved: boolean) =>
    send("setHttpVodApproval", { approved }) as Promise<boolean>,
};

export type PinMemory = {
  read(): string | undefined;
  update(pin: string | undefined): void;
};

export function createPinMemory(username: string, initial?: string): PinMemory {
  let saved = initial;
  return {
    read: () => saved,
    update(pin) {
      if (pin === saved) return;
      saved = pin;
      void send("savePin", { username, pin: pin ?? null }).catch(
        () => undefined,
      );
    },
  };
}

export const androidPlayer = {
  start: (
    stream: Stream,
    kind: PlaybackRequest["kind"],
    resume: number | undefined,
    allowLegacyVod: boolean,
    playWhenReady?: boolean,
  ) => send("play", { ...stream, kind, resume, allowLegacyVod, playWhenReady }),
  stop: () => {
    void send("stop", {}).catch(() => undefined);
  },
};

export function setNativeBackHandling(enabled: boolean) {
  if (bridge) void send("backState", { enabled }).catch(() => undefined);
}
