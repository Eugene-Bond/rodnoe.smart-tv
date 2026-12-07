import { ProviderError } from "../provider-core";

export const API_BASE = "https://core.rodnoe.tv/iptv/api/v1/json/";

export const commands = [
  "login",
  "logout",
  "noop",
  "get_account_info",
  "get_channels_tv",
  "get_epg",
  "get_audio_lang",
  "get_quality_tv",
  "get_type_movie",
  "get_genre_movie",
  "get_lang_movie",
  "get_country_movie",
  "get_quality_movie",
  "get_list_movie",
  "get_url_movie",
  "get_url_tv",
  "get_favorites_tv",
  "get_favorites_movie",
  "set_favorites_tv",
  "set_favorites_movie",
  "get_settings",
  "set",
  "confirm",
] as const;

export type Command = (typeof commands)[number];
export type Parameters = Record<string, string>;
export type Transport = (
  command: Command,
  fields: Parameters,
  signal?: AbortSignal,
) => Promise<unknown>;

const READS = new Set<Command>([
  "get_account_info",
  "get_channels_tv",
  "get_epg",
  "get_audio_lang",
  "get_quality_tv",
  "get_type_movie",
  "get_genre_movie",
  "get_lang_movie",
  "get_country_movie",
  "get_quality_movie",
  "get_list_movie",
  "get_favorites_tv",
  "get_favorites_movie",
  "get_settings",
]);

export function postTransport(
  fetcher: typeof fetch = fetch,
  timeoutMs = 12_000,
): Transport {
  return async (command, fields, signal) => {
    const request = new AbortController();
    const cancel = () => request.abort();
    if (signal?.aborted) throw new ProviderError("cancelled");
    signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(cancel, timeoutMs);
    try {
      const response = await fetcher(`${API_BASE}${command}`, {
        method: "POST",
        body: new URLSearchParams(fields),
        credentials: "omit",
        mode: "cors",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        signal: request.signal,
      });
      if (response.status === 429) throw new ProviderError("rateLimit");
      if (!response.ok)
        throw new ProviderError(
          response.status >= 500 ? "network" : "provider",
        );
      try {
        return await response.json();
      } catch {
        if (request.signal.aborted)
          throw new ProviderError(signal?.aborted ? "cancelled" : "timeout");
        throw new ProviderError("invalidResponse");
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (request.signal.aborted)
        throw new ProviderError(signal?.aborted ? "cancelled" : "timeout");
      throw new ProviderError("network");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
}

export function boundedTransport(transport: Transport, limit = 3): Transport {
  let active = 0;
  const queue: (() => void)[] = [];
  return async (command, fields, signal) => {
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new ProviderError("cancelled"));
        return;
      }
      const launch = () => {
        signal?.removeEventListener("abort", cancel);
        active += 1;
        resolve();
      };
      const cancel = () => {
        const index = queue.indexOf(launch);
        if (index >= 0) queue.splice(index, 1);
        reject(new ProviderError("cancelled"));
      };
      if (active < limit) launch();
      else {
        queue.push(launch);
        signal?.addEventListener("abort", cancel, { once: true });
      }
    });
    try {
      return await transport(command, fields, signal);
    } catch (error) {
      if (
        !READS.has(command) ||
        !(error instanceof ProviderError) ||
        !["network", "timeout"].includes(error.code)
      )
        throw error;
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
      if (signal?.aborted) throw new ProviderError("cancelled");
      return await transport(command, fields, signal);
    } finally {
      active -= 1;
      queue.shift()?.();
    }
  };
}
