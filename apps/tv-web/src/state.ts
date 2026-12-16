import { create } from "zustand";
import {
  emptyLibrary,
  libraryStorage,
  updateProgress,
  type Library,
} from "../../../packages/platform-core";
import type {
  Account,
  Channel,
  Content,
  PlaybackRequest,
  Program,
} from "../../../packages/provider-core";

export type Section =
  | "home"
  | "live"
  | "guide"
  | "archive"
  | "movies"
  | "series"
  | "collections"
  | "library"
  | "search"
  | "settings";
export type Playback = {
  request: PlaybackRequest;
  content: Content;
  resume?: number;
};

export function livePlayback(channel: Channel): Playback {
  return {
    content: {
      kind: "other",
      id: channel.id,
      title: channel.title,
      image: channel.image,
      fixtureArt: channel.fixtureArt,
    },
    request: { kind: "live", id: channel.id },
  };
}

type Overlay =
  | { kind: "details"; item: Content }
  | { kind: "program"; program: Program; channel: Channel }
  | { kind: "play"; playback: Playback };
const overlayFocus = {
  details: "detail-back",
  program: "program-back",
  play: "player-back",
};
/** Artwork shown behind the page for the most recently focused item. */
export interface Ambient {
  image?: string;
  art?: number;
  logo?: boolean;
}
export interface View {
  overlay: Overlay;
  returnFocus: string;
}
interface State {
  section: Section;
  overlays: View[];
  focus: string;
  library: Library;
  ambient?: Ambient;
  setAmbient(ambient: Ambient | undefined): void;
  goto(section: Section): void;
  open(overlay: Overlay, returnFocus: string): void;
  back(): void;
  reset(): void;
  loadLibrary(
    provider: string,
    account: Account,
    normalizeContent?: (item: Content) => Content,
  ): void;
  toggleWatchlist(content: Content): void;
  saveProgress(playback: Playback, position: number, duration: number): void;
  clearHistory(): void;
}

let storage: ReturnType<typeof libraryStorage> | undefined;
export const useApp = create<State>((set, get) => {
  const persist = (library: Library) => {
    set({ library });
    storage?.save(library);
  };
  return {
    section: "home",
    overlays: [],
    focus: "nav-home",
    library: emptyLibrary(),
    ambient: undefined,
    setAmbient: (ambient) => {
      const current = get().ambient;
      if (
        current?.image === ambient?.image &&
        current?.art === ambient?.art &&
        current?.logo === ambient?.logo
      )
        return;
      set({ ambient });
    },
    goto: (section) =>
      set({
        section,
        overlays: [],
        focus: `nav-${section}`,
        ambient: undefined,
      }),
    open: (overlay, returnFocus) =>
      set((state) => ({
        overlays: [...state.overlays, { overlay, returnFocus }],
        focus: overlayFocus[overlay.kind],
      })),
    back: () =>
      set((state) => {
        const current = state.overlays[state.overlays.length - 1];
        if (current)
          return {
            overlays: state.overlays.slice(0, -1),
            focus: current.returnFocus,
          };
        return { section: "home", focus: "nav-home" };
      }),
    reset: () => {
      storage = undefined;
      set({
        section: "home",
        overlays: [],
        focus: "nav-home",
        library: emptyLibrary(),
        ambient: undefined,
      });
    },
    loadLibrary: (provider, account, normalizeContent) => {
      try {
        storage = libraryStorage(provider, account.id, localStorage);
      } catch {
        storage = undefined;
      }
      const library = storage?.load() ?? emptyLibrary();
      if (normalizeContent) {
        library.watchlist = library.watchlist.map(normalizeContent);
        library.progress = library.progress.map((entry) => ({
          ...entry,
          content: normalizeContent(entry.content),
        }));
      }
      set({ library });
    },
    toggleWatchlist: (content) => {
      const library = get().library;
      const saved = library.watchlist.some((item) => item.id === content.id);
      persist({
        ...library,
        watchlist: saved
          ? library.watchlist.filter((item) => item.id !== content.id)
          : [content, ...library.watchlist].slice(0, 200),
      });
    },
    saveProgress: ({ content, request }, position, duration) => {
      const library = get().library;
      const updated = updateProgress(
        library,
        content,
        request,
        position,
        duration,
      );
      if (updated !== library) persist(updated);
    },
    clearHistory: () => persist({ ...get().library, progress: [] }),
  };
});
