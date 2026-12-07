import {
  HOUR,
  ProviderError,
  type CatalogueFacet,
  type Channel,
  type Content,
  type FilterOption,
  type Program,
  type Provider,
} from "../provider-core";

export const DEMO_ACCOUNT = { id: "preview", displayName: "Demo viewer" };
const baseChannels: Channel[] = [
  {
    id: "terra",
    number: 1,
    title: "Terra",
    groupId: "documentary",
    archive: true,
    fixtureArt: 0,
  },
  {
    id: "frontier",
    number: 2,
    title: "Frontier",
    groupId: "entertainment",
    archive: true,
    fixtureArt: 1,
  },
  {
    id: "metro",
    number: 3,
    title: "Metro",
    groupId: "entertainment",
    archive: true,
    fixtureArt: 2,
  },
  {
    id: "atlas",
    number: 4,
    title: "Atlas",
    groupId: "documentary",
    archive: true,
    fixtureArt: 3,
  },
  {
    id: "coast",
    number: 5,
    title: "Coastline",
    groupId: "documentary",
    archive: true,
    fixtureArt: 4,
  },
  {
    id: "studio",
    number: 6,
    title: "Studio 6",
    groupId: "entertainment",
    archive: false,
    protected: true,
    fixtureArt: 5,
  },
];
const lineups = [
  ["The Sleeping Mountain", "A Higher Horizon", "Wild Seasons"],
  ["Desert Roads", "Beyond the Canyon", "The Last Outpost"],
  ["Night Markets", "City After Dark", "The Commuters"],
  ["Rails Across the Alps", "The Night Train", "Next Stop"],
  ["Blue Frontier", "The Long Tide", "Life at the Shore"],
  ["Late Session", "Sound Check", "Signal Room"],
];
const content: Content[] = [
  {
    id: "lighthouse",
    kind: "movie",
    title: "Lighthouse at the Edge",
    year: 2026,
    genre: "Documentary",
    description:
      "On a remote Atlantic island, a lighthouse keeper prepares for the last crossing of the season as a winter storm closes in.",
    image: "art/lighthouse.webp",
    backdrop: "art/lighthouse.webp",
  },
  {
    id: "summit",
    kind: "movie",
    title: "Where the Earth Rises",
    year: 2025,
    genre: "Documentary",
    description: "A slow ascent through a landscape shaped by fire and snow.",
    fixtureArt: 0,
  },
  {
    id: "desert",
    kind: "movie",
    title: "Road Through Rust",
    year: 2024,
    genre: "Adventure",
    description: "Two travelers follow a forgotten road across the desert.",
    fixtureArt: 1,
  },
  {
    id: "markets",
    kind: "series",
    title: "Cities After Dark",
    year: 2026,
    genre: "Travel",
    description:
      "When the shops close and the street lights come on, a different city takes shape.",
    fixtureArt: 2,
  },
  {
    id: "rails",
    kind: "series",
    title: "The Last Platform",
    year: 2025,
    genre: "Travel",
    fixtureArt: 3,
  },
  {
    id: "ocean",
    kind: "movie",
    title: "Under the Break",
    year: 2025,
    genre: "Nature",
    fixtureArt: 4,
  },
  {
    id: "sound",
    kind: "movie",
    title: "Rooms of Sound",
    year: 2025,
    genre: "Music",
    fixtureArt: 5,
  },
  {
    id: "collection",
    kind: "collection",
    title: "Earth, After Hours",
    fixtureArt: 4,
  },
  { id: "markets-season", kind: "season", title: "Season 1", fixtureArt: 2 },
  {
    id: "markets-1",
    kind: "episode",
    title: "Episode 1 · Neon Streets",
    fixtureArt: 2,
  },
  {
    id: "markets-2",
    kind: "episode",
    title: "Episode 2 · The Last Train",
    fixtureArt: 3,
  },
  {
    id: "rails-1",
    kind: "episode",
    title: "Episode 1 · The Alpine Line",
    fixtureArt: 3,
  },
  {
    id: "untitled-shore",
    kind: "movie",
    title: "A Quiet Shore",
    genre: "Drama",
  },
];
const children: Record<string, string[]> = {
  markets: ["markets-season"],
  "markets-season": ["markets-1", "markets-2"],
  rails: ["rails-1"],
  collection: ["summit", "markets", "ocean"],
};
const catalogueOptions: Record<
  Exclude<CatalogueFacet, "genre">,
  FilterOption[]
> = {
  type: [
    { id: "movie", title: "Movie", contentKind: "movie" },
    { id: "series", title: "TV series", contentKind: "series" },
    { id: "season", title: "Season", contentKind: "season" },
    { id: "episode", title: "Episode", contentKind: "episode" },
    { id: "collection", title: "Collection", contentKind: "collection" },
    { id: "image", title: "Image", contentKind: "image" },
  ],
  language: [
    { id: "en", title: "en" },
    { id: "ru", title: "ru" },
  ],
  country: [
    { id: "ie", title: "Ireland" },
    { id: "ca", title: "Canada" },
  ],
  quality: [
    { id: "1080", title: "1080p" },
    { id: "720", title: "720p" },
  ],
};
const channelOptions = {
  language: [
    { id: "eng", title: "eng" },
    { id: "rus", title: "rus" },
  ],
  quality: [
    { id: "hq", title: "High" },
    { id: "mq", title: "Standard" },
  ],
};

export type FixtureScenario =
  "normal" | "empty" | "network" | "expired" | "large";
const largeChannels = Array.from({ length: 240 }, (_, index): Channel => {
  const base = baseChannels[index % baseChannels.length]!;
  return {
    ...base,
    id: `test-${index}`,
    number: index + 10,
    title: `${base.title} ${index + 10}`,
  };
});
const largeMovies = Array.from({ length: 28 }, (_, index): Content => ({
  id: `test-movie-${index}`,
  kind: "movie",
  title: `Catalogue movie ${index + 1}`,
  fixtureArt: index % 6,
}));

export function createMockProvider(
  options: { scenario?: FixtureScenario; clock?: () => number } = {},
): Provider {
  const clock = options.clock ?? Date.now;
  const scenario = options.scenario ?? "normal";
  let session = true;
  let channelFavorites = ["terra", "metro"];
  let movieFavorites: string[] = [];
  let serverId = "local";
  const channels =
    scenario === "large" ? [...baseChannels, ...largeChannels] : baseChannels;
  const titles = scenario === "large" ? [...content, ...largeMovies] : content;
  const catalogue = () => ({ channels: [], groups: [] });
  const check = (signal?: AbortSignal) => {
    if (signal?.aborted) throw new ProviderError("cancelled");
    if (scenario === "network") throw new ProviderError("network");
    if (scenario === "expired" || !session) throw new ProviderError("expired");
  };
  const schedule = (
    channel: Channel,
    start: number,
    end: number,
  ): Program[] => {
    const index = Math.max(
      0,
      baseChannels.findIndex((entry) => entry.id === channel.id),
    );
    const first = Math.floor(start / HOUR) * HOUR;
    return Array.from(
      { length: Math.min(24, Math.max(0, Math.ceil((end - first) / HOUR))) },
      (_, offset) => {
        const from = first + offset * HOUR;
        return {
          id: `${channel.id}:${from}`,
          channelId: channel.id,
          title: lineups[index]![Math.abs(Math.floor(from / HOUR) % 3)]!,
          description:
            "An hour of original documentary and entertainment programming.",
          start: from,
          end: from + HOUR,
          archive: channel.archive && from < clock(),
        };
      },
    );
  };
  return {
    id: "fixture",
    async login(credentials) {
      if (credentials.username !== "demo" || credentials.password !== "demo")
        throw new ProviderError("credentials");
      session = true;
      return DEMO_ACCOUNT;
    },
    async validateSession(signal) {
      check(signal);
    },
    async logout() {
      session = false;
    },
    async channels(signal, filters) {
      check(signal);
      if (scenario === "empty") return catalogue();
      const now = clock();
      return {
        groups: [
          { id: "documentary", title: "Documentary" },
          { id: "entertainment", title: "Entertainment" },
        ],
        channels: channels
          .filter(
            (channel) =>
              (!filters?.languageId ||
                filters.languageId === (channel.number % 2 ? "eng" : "rus")) &&
              (!filters?.qualityId ||
                filters.qualityId === (channel.archive ? "hq" : "mq")),
          )
          .map((channel) => {
            const [current, next] = schedule(channel, now, now + 2 * HOUR);
            return { ...channel, current, next };
          }),
      };
    },
    async guide(input, signal) {
      check(signal);
      return scenario === "empty"
        ? []
        : channels
            .filter((channel) => input.channelIds.includes(channel.id))
            .flatMap((channel) => schedule(channel, input.start, input.end));
    },
    async channelOptions(facet, signal) {
      check(signal);
      return scenario === "empty" ? [] : channelOptions[facet];
    },
    async catalogueOptions(facet, signal) {
      check(signal);
      if (scenario === "empty") return [];
      if (facet !== "genre") return catalogueOptions[facet];
      return [
        ...new Set(
          titles
            .map((item) => item.genre)
            .filter((value): value is string => Boolean(value)),
        ),
      ].map((title) => ({ id: title, title }));
    },
    async catalogue(input, signal) {
      check(signal);
      if (scenario === "empty") return { items: [] };
      const subset = input.parentId
        ? (children[input.parentId] ?? [])
        : undefined;
      const search = input.search?.toLocaleLowerCase();
      const kind = input.typeId ?? input.kind;
      const items = titles.filter(
        (item) =>
          (!kind || item.kind === kind) &&
          (!input.genreIds?.length ||
            input.genreIds.every(
              (genre) =>
                item.genre === genre ||
                (item.id === "summit" && genre === "Adventure"),
            )) &&
          (!subset || subset.includes(item.id)) &&
          (!input.ids || input.ids.includes(item.id)) &&
          (subset ||
            input.ids ||
            kind ||
            !["season", "episode"].includes(item.kind)) &&
          (!input.languageId ||
            input.languageId === (item.id === "sound" ? "ru" : "en")) &&
          (!input.countryId ||
            input.countryId === (item.id === "lighthouse" ? "ie" : "ca")) &&
          (!input.qualityId ||
            input.qualityId === (item.year === 2026 ? "1080" : "720")) &&
          (input.yearFrom === undefined ||
            (item.year !== undefined && item.year >= input.yearFrom)) &&
          (input.yearTo === undefined ||
            (item.year !== undefined && item.year <= input.yearTo)) &&
          (!search || item.title.toLocaleLowerCase().includes(search)),
      );
      if (input.sort === "title" || input.sort === "titleDescending")
        items.sort((first, second) => first.title.localeCompare(second.title));
      if (input.sort === "oldest" || input.sort === "titleDescending")
        items.reverse();
      const page = input.page ?? 1;
      return {
        items: items.slice((page - 1) * 24, page * 24),
        nextPage: page * 24 < items.length ? page + 1 : undefined,
      };
    },
    async resolve(request, signal) {
      check(signal);
      const item = (request.kind === "vod" ? content : channels).find(
        (entry) => entry.id === request.id,
      );
      if (!item) throw new ProviderError("unavailable");
      if (item.protected && request.pin !== "1234")
        throw new ProviderError("parental");
      return { url: "./demo.webm", format: "file" };
    },
    async favorites(kind, signal) {
      check(signal);
      return (kind === "channel" ? channelFavorites : movieFavorites).slice();
    },
    async setFavorites(kind, ids) {
      check();
      if (kind === "channel") channelFavorites = ids.slice();
      else movieFavorites = ids.slice();
      return ids.slice();
    },
    async settings(signal) {
      check(signal);
      return { serverId, servers: [{ id: "local", title: "Demo server" }] };
    },
    async updateServer(id) {
      check();
      if (id !== "local") throw new ProviderError("restriction");
      serverId = id;
    },
  };
}
