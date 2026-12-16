import md5 from "md5";
import { z } from "zod";
import {
  HOUR,
  ProviderError,
  type CatalogueFacet,
  type CatalogueQuery,
  type Channel,
  type ChannelCatalogue,
  type Content,
  type ContentKind,
  type FilterOption,
  type Program,
  type Provider,
  type Stream,
} from "../provider-core";
import { objectSchema, SessionManager, type WireObject } from "./session";
import {
  API_BASE,
  boundedTransport,
  postTransport,
  type Command,
  type Parameters,
  type Transport,
} from "./transport";

const kinds: Record<string, ContentKind> = {
  "1": "movie",
  "3": "season",
  "4": "episode",
  "5": "collection",
  "6": "series",
};
const types: Partial<Record<ContentKind, string>> = {
  movie: "1",
  season: "3",
  episode: "4",
  collection: "5",
  series: "6",
};
const catalogueCommands = {
  type: "get_type_movie",
  genre: "get_genre_movie",
  language: "get_lang_movie",
  country: "get_country_movie",
  quality: "get_quality_movie",
} as const satisfies Record<CatalogueFacet, Command>;
const identifier = z
  .union([z.string().min(1), z.number().finite()])
  .transform(String);
const itemSchema = z.looseObject({ id: identifier });

function object(value: unknown): WireObject {
  const parsed = objectSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

function list(value: unknown): unknown[] {
  const items = Array.isArray(value) ? value : object(value).item;
  if (Array.isArray(items)) return items;
  return items === undefined || items === null ? [] : [items];
}

const string = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;
// Some display fields still contain escaped quotes after JSON decoding.
const displayText = (value: unknown) =>
  string(value)?.replace(/\\+(["'])/g, "$1");

export function normalizeRodnoeContentText(item: Content): Content {
  return {
    ...item,
    title: displayText(item.title) ?? item.title,
    description: displayText(item.description),
    genre: displayText(item.genre),
  };
}

const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : typeof value === "string" &&
        value.trim() &&
        Number.isFinite(Number(value))
      ? Number(value)
      : undefined;
const id = (value: unknown) => string(value) ?? number(value)?.toString();
const flag = (value: unknown) => value === true || value === 1 || value === "1";

function filterOptions(
  value: unknown,
  key: "id" | "code" | "title" = "id",
): FilterOption[] {
  if (value === undefined) throw new ProviderError("invalidResponse");
  const options = new Map<string, FilterOption>();
  for (const raw of list(value)) {
    const option = object(raw);
    const optionId = id(option[key]);
    const title = displayText(option.title ?? option.name) ?? optionId;
    if (optionId && title && !options.has(optionId))
      options.set(optionId, { id: optionId, title });
  }
  return [...options.values()];
}

const apiOrigin = new URL(API_BASE).origin;
const channelLogoOrigin = "https://xlink.ws";
const channelLogoPath = "/iptv/core/img/ico/tv/";
const fireTvVodOrigin = "http://185.97.150.12:9274";

function providerUrl(value: unknown): URL | undefined {
  const source = string(value);
  if (!source || /\s/.test(source)) return undefined;
  try {
    const url = new URL(source, apiOrigin);
    if (!url.username && !url.password) return url;
  } catch {
    // Individual catalogue entries can contain malformed URLs.
  }
  return undefined;
}

function artworkUrl(value: unknown, kind?: "channel"): string | undefined {
  const url = providerUrl(value);
  if (!url) return undefined;
  if (url.protocol === "http:" && !url.port && !url.search) {
    url.protocol = "https:";
    const providerArtwork =
      url.origin === apiOrigin && url.pathname.startsWith("/img/");
    const channelLogo =
      kind === "channel" &&
      url.origin === channelLogoOrigin &&
      url.pathname.startsWith(channelLogoPath);
    if (!providerArtwork && !channelLogo) return undefined;
  }
  return url.protocol === "https:" ? url.href : undefined;
}

function program(raw: unknown, channelId: string): Program | undefined {
  const source = object(raw);
  const start = number(source.begin ?? source.start);
  const end = number(source.end);
  const title = displayText(source.title);
  if (start === undefined || end === undefined || end <= start || !title)
    return undefined;
  return {
    id: `${channelId}:${start}`,
    channelId,
    title,
    description: displayText(source.info),
    start: start * 1000,
    end: end * 1000,
    archive: flag(source.has_archive),
  };
}

function channelArtwork(
  source: WireObject,
  templates: string[],
): string | undefined {
  const icon = string(source.icon);
  if (!icon) return undefined;
  if (
    icon.includes("/") ||
    /\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(icon)
  )
    return artworkUrl(icon, "channel");
  let encoded: string;
  try {
    encoded = encodeURIComponent(icon);
  } catch {
    return undefined;
  }
  for (const template of templates) {
    const url = artworkUrl(template.replace(/%ICON%|%s/g, encoded), "channel");
    if (url) return url;
  }
  return icon.includes(".") ? artworkUrl(icon, "channel") : undefined;
}

function channels(response: WireObject, filtered = false): ChannelCatalogue {
  if (
    response.channels === undefined &&
    !(filtered && response.groups !== undefined)
  )
    throw new ProviderError("invalidResponse");
  const icons = object(response.icons);
  const templates = [
    ...new Set([
      icons.middle,
      icons.playback,
      icons.small,
      icons.default,
      icons.w40h30,
      ...Object.values(icons),
    ]),
  ].filter(
    (value): value is string =>
      typeof value === "string" && /%ICON%|%s/.test(value),
  );
  return {
    channels: list(response.channels)
      .flatMap((item): Channel[] => {
        const parsed = itemSchema.safeParse(item);
        if (!parsed.success) return [];
        const source = parsed.data;
        const title = displayText(source.name);
        if (!title) return [];
        const epg = object(source.epg);
        return [
          {
            id: source.id,
            title,
            number: number(source.number) ?? 0,
            groupId: id(source.group_id),
            image: channelArtwork(source, templates),
            archive: flag(source.has_archive),
            protected: flag(source.protected),
            current: program(epg.cur ?? epg.current ?? epg.now, source.id),
            next: program(epg.next, source.id),
          },
        ];
      })
      .sort((a, b) => a.number - b.number),
    groups: list(response.groups).flatMap((item) => {
      const parsed = itemSchema.safeParse(item);
      const title =
        parsed.success && displayText(parsed.data.name ?? parsed.data.title);
      return parsed.success && title ? [{ id: parsed.data.id, title }] : [];
    }),
  };
}

function content(raw: unknown): Content[] {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return [];
  const source = parsed.data;
  const title = string(source.title);
  if (!title) return [];
  const runtime = number(source.time);
  return [
    normalizeRodnoeContentText({
      id: source.id,
      kind: kinds[String(source.type)] ?? "other",
      title,
      description: string(source.description),
      image: artworkUrl(source.pic),
      year: number(source.year),
      runtimeSeconds: runtime && runtime > 0 ? runtime : undefined,
      genre: string(source.genre),
      protected: flag(source.protected),
    }),
  ];
}

function favorites(response: WireObject): string[] {
  return typeof response.favorites === "string"
    ? response.favorites
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    : [];
}

export function createRodnoeProvider(
  transport: Transport = postTransport(),
  options: { allowLegacyVod?: boolean } = {},
): Provider & { loginSaved(username: string): ReturnType<Provider["login"]> } {
  const session = new SessionManager(boundedTransport(transport));
  let loginInFlight: ReturnType<Provider["login"]> | undefined;
  const signIn = (username: string, start: () => Promise<string>) => {
    if (loginInFlight) return loginInFlight;
    const attempt = start()
      .then(async () => {
        const response = await session.call("get_account_info");
        const account = object(response.account);
        return {
          id: md5(username),
          displayName: string(account.name) ?? username,
        };
      })
      .catch((error: unknown) => {
        if (loginInFlight === attempt)
          void session.logout().catch(() => undefined);
        throw error;
      })
      .finally(() => {
        if (loginInFlight === attempt) loginInFlight = undefined;
      });
    loginInFlight = attempt;
    return attempt;
  };
  return {
    id: "rodnoe",
    login(credentials) {
      if (loginInFlight) return loginInFlight;
      const username = credentials.username.trim();
      if (!username || !credentials.password)
        return Promise.reject(new ProviderError("credentials"));
      return signIn(username, () =>
        session.start({ ...credentials, username }),
      );
    },
    loginSaved(username) {
      // The native transport adds the saved digest to the request.
      return signIn(username, () => session.startSaved(username));
    },
    async validateSession(signal) {
      await session.call("noop", {}, signal);
    },
    logout() {
      loginInFlight = undefined;
      return session.logout();
    },
    async channels(signal, filters) {
      return channels(
        await session.call(
          "get_channels_tv",
          {
            with_epg: "1",
            with_groups: "1",
            ...(filters?.languageId ? { afilter: filters.languageId } : {}),
            ...(filters?.qualityId ? { quality: filters.qualityId } : {}),
          },
          signal,
        ),
        Boolean(filters?.languageId || filters?.qualityId),
      );
    },
    async guide(input, signal) {
      if (!input.channelIds.length || input.end <= input.start) return [];
      const response = await session.call(
        "get_epg",
        {
          cid: input.channelIds.slice(0, 20).join(","),
          from_uts: String(Math.floor(input.start / 1000)),
          hours: String(
            Math.min(24, Math.ceil((input.end - input.start) / HOUR)),
          ),
        },
        signal,
      );
      if (response.channels === undefined)
        throw new ProviderError("invalidResponse");
      return list(response.channels).flatMap((item) => {
        const source = object(item);
        const channelId = id(source.id);
        if (!channelId) return [];
        return list(source.epg).flatMap((raw) => {
          const parsed = program(raw, channelId);
          return parsed ? [parsed] : [];
        });
      });
    },
    async channelOptions(facet, signal) {
      if (facet === "language") {
        const response = await session.call("get_audio_lang", {}, signal);
        return filterOptions(response.lang, "title");
      }
      const response = await session.call("get_quality_tv", {}, signal);
      return filterOptions(response.groups, "code");
    },
    async catalogueOptions(facet, signal) {
      const response = await session.call(catalogueCommands[facet], {}, signal);
      const options = filterOptions(response.groups);
      return facet === "type"
        ? options.map((option) => ({
            ...option,
            contentKind: option.id === "2" ? "image" : kinds[option.id],
          }))
        : options;
    },
    async catalogue(input: CatalogueQuery, signal) {
      const limit = 24;
      const page = Math.max(1, Math.min(1000, Math.floor(input.page ?? 1)));
      const fields: Parameters = {
        extended: "1",
        limit: String(limit),
        page: String(page),
      };
      const type = input.typeId ?? (input.kind && types[input.kind]);
      if (type) fields.type = type;
      if (input.parentId) fields.parent = input.parentId;
      if (input.genreIds?.length) fields.genre = input.genreIds.join(",");
      if (input.languageId) fields.lang = input.languageId;
      if (input.countryId) fields.country = input.countryId;
      if (input.qualityId) fields.quality = input.qualityId;
      const { yearFrom, yearTo } = input;
      if (yearFrom !== undefined && yearTo !== undefined)
        fields.year =
          yearFrom === yearTo ? String(yearFrom) : `${yearFrom},${yearTo}`;
      else if (yearFrom !== undefined) fields.year = `>${yearFrom - 1}`;
      else if (yearTo !== undefined) fields.year = `<${yearTo + 1}`;
      if (input.sort === "title" || input.sort === "titleDescending")
        fields.sort = "name";
      if (input.sort === "title" || input.sort === "oldest") fields.order = "1";
      if (input.ids?.length) fields.idlist = input.ids.slice(0, 100).join(",");
      if (input.search) {
        const word = Array.from(input.search.trim()).slice(0, 50).join("");
        if (Array.from(word).length < 3) return { items: [] };
        fields.word = word;
      }
      const response = await session.call("get_list_movie", fields, signal);
      const entries = list(response.groups);
      const total = number(response.count ?? object(response.options).count);
      if (response.groups === undefined && total !== 0)
        throw new ProviderError("invalidResponse");
      return {
        items: entries.flatMap(content),
        nextPage:
          page < 1000 &&
          entries.length > 0 &&
          (total === undefined
            ? entries.length === limit
            : page * limit < total)
            ? page + 1
            : undefined,
      };
    },
    async resolve(request, signal): Promise<Stream> {
      const fields = {
        cid: request.id,
        ...(request.kind !== "vod" ? { vformat: "hls" } : {}),
        ...(request.kind === "archive"
          ? { uts: String(Math.floor(request.start / 1000)) }
          : {}),
        ...(request.pin ? { protect_code: request.pin } : {}),
      };
      const response = await session.call(
        request.kind === "vod" ? "get_url_movie" : "get_url_tv",
        fields,
        signal,
      );
      const url = providerUrl(response.url);
      if (!url)
        throw new ProviderError(response.url ? "unsupported" : "unavailable");
      if (url.protocol === "http:") {
        if (!options.allowLegacyVod || request.kind !== "vod")
          throw new ProviderError("insecureStream");
        if (url.origin !== fireTvVodOrigin)
          throw new ProviderError("unapprovedVodServer");
      } else if (url.protocol !== "https:") {
        throw new ProviderError("unsupported");
      }
      const path = url.pathname.toLowerCase();
      return {
        url: url.href,
        format:
          request.kind !== "vod" || path.endsWith(".m3u8")
            ? "hls"
            : /\.(mp4|webm|mp3|m4v)$/.test(path)
              ? "file"
              : "unknown",
      };
    },
    async favorites(kind, signal) {
      return favorites(
        await session.call(
          kind === "channel" ? "get_favorites_tv" : "get_favorites_movie",
          {},
          signal,
        ),
      );
    },
    async setFavorites(kind, ids) {
      return favorites(
        await session.call(
          kind === "channel" ? "set_favorites_tv" : "set_favorites_movie",
          { val: ids.join(",") },
          undefined,
          false,
        ),
      );
    },
    async settings(signal) {
      const response = await session.call("get_settings", {}, signal);
      const settings =
        response.settings === undefined ? response : object(response.settings);
      return {
        serverId: id(settings.media_server_id),
        timeShiftHours: number(settings.time_shift),
        servers: list(settings.media_servers).flatMap((entry) => {
          const source = object(entry);
          const serverId = id(source.id ?? source.ip);
          const title = string(
            source.title ?? source.name ?? source.descr ?? source.ip,
          );
          return serverId && title ? [{ id: serverId, title }] : [];
        }),
      };
    },
    async updateServer(serverId) {
      await session.call(
        "set",
        { var: "media_server_id", val: serverId },
        undefined,
        false,
      );
    },
    async confirm(id, answer) {
      await session.call(
        "confirm",
        { id, answer: answer ? "1" : "0" },
        undefined,
        false,
      );
    },
  };
}
