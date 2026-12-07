export type EpochMillis = number;
export type ContentKind =
  "movie" | "series" | "season" | "episode" | "collection" | "other";

export interface Account {
  id: string;
  displayName: string;
}

export interface Channel {
  id: string;
  number: number;
  title: string;
  groupId?: string;
  image?: string;
  archive: boolean;
  protected?: boolean;
  current?: Program;
  next?: Program;
  fixtureArt?: number;
}

export interface ChannelGroup {
  id: string;
  title: string;
}

export interface ChannelCatalogue {
  channels: Channel[];
  groups: ChannelGroup[];
}

export interface ChannelFilters {
  languageId?: string;
  qualityId?: string;
}

export interface Program {
  id: string;
  channelId: string;
  title: string;
  description?: string;
  start: EpochMillis;
  end: EpochMillis;
  archive: boolean;
}

export interface Content {
  id: string;
  kind: ContentKind;
  title: string;
  description?: string;
  image?: string;
  backdrop?: string;
  genre?: string;
  year?: number;
  runtimeSeconds?: number;
  protected?: boolean;
  fixtureArt?: number;
}

export interface FilterOption {
  id: string;
  title: string;
  contentKind?: ContentKind | "image";
}

export type CatalogueFacet =
  "type" | "genre" | "language" | "country" | "quality";
export type CatalogueSort = "recent" | "oldest" | "title" | "titleDescending";

export interface CatalogueQuery {
  kind?: ContentKind;
  typeId?: string;
  parentId?: string;
  ids?: string[];
  search?: string;
  genreIds?: string[];
  languageId?: string;
  countryId?: string;
  qualityId?: string;
  yearFrom?: number;
  yearTo?: number;
  sort?: CatalogueSort;
  page?: number;
}

export interface CataloguePage {
  items: Content[];
  nextPage?: number;
}

export interface GuideQuery {
  channelIds: string[];
  start: EpochMillis;
  end: EpochMillis;
}

export type PlaybackRequest =
  | { kind: "live"; id: string; pin?: string }
  | { kind: "archive"; id: string; start: EpochMillis; pin?: string }
  | { kind: "vod"; id: string; pin?: string };

export interface Stream {
  url: string;
  format: "hls" | "file" | "unknown";
}

export interface Credentials {
  username: string;
  password: string;
}

export interface ProviderSettings {
  serverId?: string;
  servers: { id: string; title: string }[];
  timeShiftHours?: number;
}

export interface Provider {
  readonly id: string;
  login(credentials: Credentials): Promise<Account>;
  validateSession(signal?: AbortSignal): Promise<void>;
  logout(): Promise<void>;
  channels(
    signal?: AbortSignal,
    filters?: ChannelFilters,
  ): Promise<ChannelCatalogue>;
  guide(input: GuideQuery, signal?: AbortSignal): Promise<Program[]>;
  channelOptions(
    facet: "language" | "quality",
    signal?: AbortSignal,
  ): Promise<FilterOption[]>;
  catalogueOptions(
    facet: CatalogueFacet,
    signal?: AbortSignal,
  ): Promise<FilterOption[]>;
  catalogue(
    input: CatalogueQuery,
    signal?: AbortSignal,
  ): Promise<CataloguePage>;
  resolve(request: PlaybackRequest, signal?: AbortSignal): Promise<Stream>;
  favorites(kind: "channel" | "movie", signal?: AbortSignal): Promise<string[]>;
  setFavorites(kind: "channel" | "movie", ids: string[]): Promise<string[]>;
  settings(signal?: AbortSignal): Promise<ProviderSettings>;
  updateServer(id: string): Promise<void>;
  confirm?(id: string, answer: boolean): Promise<void>;
}

export type ErrorCode =
  | "credentials"
  | "expired"
  | "restriction"
  | "subscription"
  | "unavailable"
  | "parental"
  | "confirm"
  | "network"
  | "timeout"
  | "cancelled"
  | "rateLimit"
  | "invalidResponse"
  | "unsupported"
  | "insecureStream"
  | "unapprovedVodServer"
  | "vodProviderRejected"
  | "provider";

export class ProviderError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly confirmationId?: string,
  ) {
    super(code);
    this.name = "ProviderError";
  }
}

export const asErrorCode = (error: unknown): ErrorCode =>
  error instanceof ProviderError ? error.code : "provider";

export const HOUR = 60 * 60 * 1000;

export function programProgress(program: Program, now: EpochMillis): number {
  const duration = program.end - program.start;
  return duration <= 0
    ? 0
    : Math.min(1, Math.max(0, (now - program.start) / duration));
}

export function formatTime(
  time: EpochMillis,
  locale: string,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(time);
}
