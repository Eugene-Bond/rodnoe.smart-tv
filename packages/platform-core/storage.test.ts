import { describe, expect, it } from "vitest";
import { emptyLibrary, libraryStorage, updateProgress } from "./index";

describe("viewing library", () => {
  it("isolates accounts and strips PINs from resume data", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
    };
    const first = libraryStorage("fixture", "a", storage);
    const second = libraryStorage("fixture", "b", storage);
    const item = { id: "test", title: "Title", kind: "movie" } as const;
    const request = {
      id: "test",
      kind: "vod",
      pin: "sensitive-placeholder",
    } as const;
    first.save(updateProgress(first.load(), item, request, 8, 100));
    expect(first.load().progress[0]?.request).toEqual({
      id: "test",
      kind: "vod",
    });
    expect(second.load()).toEqual(emptyLibrary());
    expect([...map.values()].join("")).not.toContain("sensitive-placeholder");
    first.save(updateProgress(first.load(), item, request, 98, 100));
    expect(first.load().progress).toEqual([]);
  });
});
