import { z } from "zod";
import type { Content, PlaybackRequest } from "../provider-core";

const progressSchema = z.object({
  content: z.object({
    id: z.string(),
    kind: z.enum([
      "movie",
      "series",
      "season",
      "episode",
      "collection",
      "other",
    ]),
    title: z.string(),
    description: z.string().optional(),
    image: z.string().optional(),
    backdrop: z.string().optional(),
    genre: z.string().optional(),
    year: z.number().optional(),
    runtimeSeconds: z.number().positive().optional(),
    fixtureArt: z.number().optional(),
    protected: z.boolean().optional(),
  }),
  request: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("live"), id: z.string() }),
    z.object({ kind: z.literal("archive"), id: z.string(), start: z.number() }),
    z.object({ kind: z.literal("vod"), id: z.string() }),
  ]),
  position: z.number().nonnegative(),
  duration: z.number().positive(),
  updatedAt: z.number(),
});

export type Progress = z.infer<typeof progressSchema>;
const librarySchema = z.object({
  version: z.literal(1),
  watchlist: z.array(progressSchema.shape.content),
  progress: z.array(progressSchema),
});
export type Library = z.infer<typeof librarySchema>;
export const emptyLibrary = (): Library => ({
  version: 1,
  watchlist: [],
  progress: [],
});

export function libraryStorage(
  provider: string,
  account: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  const key = `rodnoe.library.${encodeURIComponent(provider)}.${encodeURIComponent(account)}`;
  return {
    load(): Library {
      try {
        const value = storage.getItem(key);
        if (value) {
          const parsed = librarySchema.safeParse(JSON.parse(value));
          if (parsed.success) return parsed.data;
        }
      } catch {
        // Storage can be disabled or older data can be malformed.
      }
      return emptyLibrary();
    },
    save(value: Library) {
      try {
        storage.setItem(key, JSON.stringify(value));
      } catch {
        /* Continue with the in-memory library. */
      }
    },
    clear() {
      try {
        storage.removeItem(key);
      } catch {
        /* Continue with the in-memory library. */
      }
    },
  };
}

export const playbackKey = (request: PlaybackRequest) =>
  request.kind === "archive"
    ? `archive:${request.id}:${request.start}`
    : `${request.kind}:${request.id}`;

export function updateProgress(
  library: Library,
  content: Content,
  request: PlaybackRequest,
  position: number,
  duration: number,
  now = Date.now(),
): Library {
  if (
    request.kind === "live" ||
    !Number.isFinite(duration) ||
    !Number.isFinite(position) ||
    position < 2 ||
    duration <= 0
  )
    return library;
  const key = playbackKey(request);
  const remaining = library.progress.filter(
    (item) => playbackKey(item.request) !== key,
  );
  if (position / duration < 0.94) {
    const safeRequest = progressSchema.shape.request.parse(request);
    remaining.unshift({
      content,
      request: safeRequest,
      position,
      duration,
      updatedAt: now,
    });
  }
  return { ...library, progress: remaining.slice(0, 40) };
}
