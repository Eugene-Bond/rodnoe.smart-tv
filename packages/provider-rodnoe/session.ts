import md5 from "md5";
import { z } from "zod";
import {
  ProviderError,
  type Credentials,
  type ErrorCode,
} from "../provider-core";
import type { Command, Parameters, Transport } from "./transport";

const envelope = z.looseObject({ error: z.unknown().optional() });
export const objectSchema = z.record(z.string(), z.unknown());
export type WireObject = Record<string, unknown>;

const errorCodes: Record<string, ErrorCode> = {
  ACC_WRONG: "credentials",
  ACC_EMPTY: "credentials",
  ACC_NOSUB: "subscription",
  ACC_WTYPE: "restriction",
  WRONG_IP: "restriction",
  STIMEOUT: "expired",
  BAD_SID: "expired",
  WRONG_SID: "expired",
  URL_NOT_FOUND: "unavailable",
  URL_PROTECTED: "parental",
  CONFIRM: "confirm",
};

export function parseEnvelope(body: unknown): WireObject {
  const parsed = envelope.safeParse(body);
  if (!parsed.success) throw new ProviderError("invalidResponse");
  const error = objectSchema.safeParse(parsed.data.error);
  if (error.success && typeof error.data.code === "string" && error.data.code) {
    const code = errorCodes[error.data.code.replace(/С/g, "C")] ?? "provider";
    const id = error.data.confirm_id;
    throw new ProviderError(
      code,
      code === "confirm" && (typeof id === "string" || typeof id === "number")
        ? String(id)
        : undefined,
    );
  }
  return parsed.data;
}

export function passwordDigest({ username, password }: Credentials): string {
  return md5(md5(username) + md5(password));
}

export class SessionManager {
  private session?: string;
  private loginFields?: Parameters;
  private pending?: Promise<string>;
  private generation = 0;

  constructor(private readonly request: Transport) {}

  start(credentials: Credentials): Promise<string> {
    return this.startLogin({
      login: credentials.username,
      pass: passwordDigest(credentials),
    });
  }

  startSaved(username: string): Promise<string> {
    return this.startLogin({ login: username });
  }

  private startLogin(fields: Parameters): Promise<string> {
    this.clear();
    this.loginFields = fields;
    return this.renew();
  }

  clear(): string | undefined {
    const previous = this.session;
    this.generation += 1;
    this.session = undefined;
    this.loginFields = undefined;
    this.pending = undefined;
    return previous;
  }

  private renew(): Promise<string> {
    if (this.pending) return this.pending;
    if (!this.loginFields) return Promise.reject(new ProviderError("expired"));
    const generation = this.generation;
    const renewal = this.request("login", this.loginFields)
      .then(parseEnvelope)
      .then((response) => {
        if (generation !== this.generation)
          throw new ProviderError("cancelled");
        if (typeof response.sid !== "string" || !response.sid)
          throw new ProviderError("invalidResponse");
        this.session = response.sid;
        return response.sid;
      })
      .finally(() => {
        if (this.pending === renewal) this.pending = undefined;
      });
    this.pending = renewal;
    return renewal;
  }

  async call(
    command: Command,
    args: Parameters = {},
    signal?: AbortSignal,
    retry = true,
  ): Promise<WireObject> {
    const generation = this.generation;
    const sid = this.session ?? (await this.renew());
    const send = async (session: string) => {
      if (signal?.aborted || generation !== this.generation)
        throw new ProviderError("cancelled");
      const response = parseEnvelope(
        await this.request(command, { ...args, sid: session }, signal),
      );
      if (generation !== this.generation) throw new ProviderError("cancelled");
      return response;
    };
    try {
      return await send(sid);
    } catch (error) {
      if (
        !(error instanceof ProviderError) ||
        error.code !== "expired" ||
        generation !== this.generation ||
        signal?.aborted
      )
        throw error;
      if (this.session === sid) this.session = undefined;
      if (!retry) throw error;
      return send(this.session ?? (await this.renew()));
    }
  }

  async logout(): Promise<void> {
    const sid = this.clear();
    if (sid) await this.request("logout", { sid }).then(parseEnvelope);
  }
}
