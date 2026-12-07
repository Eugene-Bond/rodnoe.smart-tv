import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  Play,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Library } from "../../../packages/platform-core";
import {
  HOUR,
  formatTime,
  type Account,
  type CatalogueSort,
  type Channel,
  type Content,
  type ContentKind,
  type Program,
  type Provider,
} from "../../../packages/provider-core";
import {
  Action,
  Artwork,
  ChannelCard,
  ContentCard,
  FocusButton,
  FocusInput,
  FocusSelect,
  focusElement,
  Row,
  Status,
} from "./components";
import { fireTvHttpApproval, fireTvScreen, isFireTvNative } from "./native";
import { livePlayback, useApp, type Section } from "./state";
import styles from "./tv.module.css";

export const channelsKey = ["channels"] as const;
export const favoritesKey = ["favorites", "channel"] as const;
const mediaContext = { genre: "Live TV", kind: "other" } as const;

function openChannel(channel: Channel, focus: string) {
  useApp
    .getState()
    .open({ kind: "play", playback: livePlayback(channel) }, focus);
}

function openDetails(item: Content, focus: string) {
  useApp.getState().open({ kind: "details", item }, focus);
}

export function Home({
  provider,
  demo,
}: {
  provider: Provider;
  demo: boolean;
}) {
  const { t } = useTranslation();
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const catalogue = useQuery({
    queryKey: ["catalogue", "home"],
    queryFn: ({ signal }) => provider.catalogue({ kind: "movie" }, signal),
    staleTime: 4 * 60_000,
  });
  const series = useQuery({
    queryKey: ["catalogue", "home-series"],
    queryFn: ({ signal }) => provider.catalogue({ kind: "series" }, signal),
    staleTime: 4 * 60_000,
  });
  const progress = useApp((state) => state.library.progress);
  const goto = useApp((state) => state.goto);
  const features =
    catalogue.data?.items.filter((item) => !item.protected) ?? [];
  const feature =
    features.find((item) => item.backdrop) ??
    features.find((item) => item.image) ??
    features[0];
  return (
    <>
      {feature ? (
        <section className={styles.hero} aria-label={feature.title}>
          {feature.backdrop || feature.fixtureArt !== undefined ? (
            <Artwork
              item={{ ...feature, image: feature.backdrop ?? feature.image }}
              eager
            />
          ) : feature.image ? (
            <div className={styles.heroPoster}>
              <Artwork item={feature} eager />
            </div>
          ) : null}
          <div className={styles.heroFade} />
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span />
              {demo ? t("featured") : (feature.genre ?? t("movies"))}
            </p>
            <h1>{feature.title}</h1>
            <div className={styles.heroMeta}>
              {feature.year && <span>{feature.year}</span>}
              {feature.genre && <span>{feature.genre}</span>}
            </div>
            {feature.description && (
              <p className={styles.heroDescription}>{feature.description}</p>
            )}
            <div className={styles.actions} data-scroll-start>
              <Action
                focusId="hero-watch"
                tone="primary"
                onClick={() =>
                  useApp.getState().open(
                    {
                      kind: "play",
                      playback: {
                        content: feature,
                        request: { kind: "vod", id: feature.id },
                      },
                    },
                    "hero-watch",
                  )
                }
              >
                <Play size={19} fill="currentColor" />
                {t("watch")}
              </Action>
              <Action
                focusId="hero-details"
                onClick={() => openDetails(feature, "hero-details")}
              >
                <Info size={20} />
                {t("details")}
              </Action>
            </div>
          </div>
        </section>
      ) : (
        <div className={styles.heroEmpty}>
          <h1>{t("home")}</h1>
          {(catalogue.isPending || catalogue.error) && (
            <Status
              loading={catalogue.isPending}
              error={catalogue.error}
              retry={
                catalogue.error ? () => void catalogue.refetch() : undefined
              }
            />
          )}
        </div>
      )}
      <div className={styles.homeShelves}>
        {channels.data?.channels.length ? (
          <Row
            title={t("liveNow")}
            live
            extra={
              <Action
                focusId="home-live-all"
                tone="plain"
                onClick={() => goto("live")}
              >
                {t("more")} <ChevronRight size={17} />
              </Action>
            }
          >
            {channels.data.channels.slice(0, 8).map((channel) => (
              <ChannelCard
                channel={channel}
                key={channel.id}
                id={`home-channel-${channel.id}`}
                onClick={() =>
                  openChannel(channel, `home-channel-${channel.id}`)
                }
              />
            ))}
          </Row>
        ) : (
          <section aria-label={t("liveNow")}>
            <h2>{t("liveNow")}</h2>
            <Status
              loading={channels.isPending}
              error={channels.error}
              retry={
                channels.error && !catalogue.error
                  ? () => void channels.refetch()
                  : undefined
              }
            />
          </section>
        )}
        {progress.length > 0 && (
          <Row title={t("continue")}>
            {progress.map((item, index) => (
              <ContentCard
                key={`${item.content.id}:${index}`}
                id={`home-resume-${index}`}
                item={item.content}
                progress={item.position / item.duration}
                onClick={() =>
                  useApp.getState().open(
                    {
                      kind: "play",
                      playback: {
                        request: item.request,
                        content: item.content,
                        resume: item.position,
                      },
                    },
                    `home-resume-${index}`,
                  )
                }
              />
            ))}
          </Row>
        )}
        {catalogue.data && catalogue.data.items.length > 1 && (
          <Row title={t("latest")} posters>
            {catalogue.data.items
              .filter((item) => item.id !== feature?.id)
              .slice(0, 10)
              .map((item) => (
                <ContentCard
                  key={item.id}
                  id={`home-content-${item.id}`}
                  poster
                  item={item}
                  onClick={() => openDetails(item, `home-content-${item.id}`)}
                />
              ))}
          </Row>
        )}
        {!!series.data?.items.length && (
          <Row title={t("series")} posters>
            {series.data.items.slice(0, 10).map((item) => (
              <ContentCard
                key={item.id}
                id={`home-series-${item.id}`}
                item={item}
                poster
                onClick={() => openDetails(item, `home-series-${item.id}`)}
              />
            ))}
          </Row>
        )}
      </div>
    </>
  );
}

export function Live({ provider }: { provider: Provider }) {
  const { t } = useTranslation();
  const [group, setGroup] = useState("all");
  const [limit, setLimit] = useState(24);
  const [nextFocus, setNextFocus] = useState<string>();
  useEffect(() => {
    if (nextFocus) focusElement(nextFocus, "more-channel");
  }, [nextFocus]);
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const favorites = useQuery({
    queryKey: favoritesKey,
    queryFn: ({ signal }) => provider.favorites("channel", signal),
  });
  const items =
    channels.data?.channels.filter(
      (channel) =>
        group === "all" ||
        (group === "favorites"
          ? favorites.data?.includes(channel.id)
          : group === channel.groupId),
    ) ?? [];
  const filters = [
    { id: "all", title: t("allChannels") },
    { id: "favorites", title: t("favorites") },
    ...(channels.data?.groups ?? []),
  ];
  const loadMore = () => {
    const next = items[limit];
    if (!next) return;
    setLimit(limit + 24);
    setNextFocus(`live-${next.id}`);
  };
  return (
    <div className={styles.page}>
      <h1>{t("live")}</h1>
      <div className={styles.actions} data-scroll-start>
        {filters.map((filter) => (
          <Action
            key={filter.id}
            focusId={`filter-${filter.id}`}
            selected={filter.id === group}
            onClick={() => {
              setGroup(filter.id);
              setLimit(24);
              setNextFocus(undefined);
            }}
          >
            {filter.title}
          </Action>
        ))}
      </div>
      {channels.isPending || channels.error || !items.length ? (
        <Status
          loading={channels.isPending}
          error={channels.error}
          retry={channels.error ? () => void channels.refetch() : undefined}
        />
      ) : (
        <>
          <div className={styles.grid}>
            {items.slice(0, limit).map((channel) => (
              <ChannelCard
                channel={channel}
                key={channel.id}
                id={`live-${channel.id}`}
                onClick={() => openChannel(channel, `live-${channel.id}`)}
              />
            ))}
          </div>
          {items.length > limit && (
            <Action focusId="more-channel" onClick={loadMore} onDown={loadMore}>
              {t("moreResults")}
            </Action>
          )}
        </>
      )}
    </div>
  );
}

function archivePosition(library: Library, program: Program) {
  return library.progress.find(
    (entry) =>
      entry.request.kind === "archive" &&
      entry.request.id === program.channelId &&
      entry.request.start === program.start,
  )?.position;
}

function openArchive(program: Program, channel: Channel, focus: string) {
  const { open, library } = useApp.getState();
  open(
    {
      kind: "play",
      playback: {
        content: {
          ...mediaContext,
          id: program.id,
          title: program.title,
          description: program.description,
          runtimeSeconds: (program.end - program.start) / 1000,
          image: channel.image,
          fixtureArt: channel.fixtureArt,
        },
        request: { kind: "archive", id: channel.id, start: program.start },
        resume: archivePosition(library, program),
      },
    },
    focus,
  );
}

export function Programme({
  program,
  channel,
}: {
  program: Program;
  channel: Channel;
}) {
  const { t, i18n } = useTranslation();
  const now = Date.now();
  const live = program.start <= now && program.end > now;
  const replay = program.archive && program.start < now;
  const resume = useApp((state) => archivePosition(state.library, program));
  const date = formatGuideDate(program.start, i18n.language);
  const start = formatTime(program.start, i18n.language);
  const end = formatTime(program.end, i18n.language);
  return (
    <main className={styles.detail}>
      <Action
        focusId="program-back"
        data-scroll-start
        tone="plain"
        onClick={useApp.getState().back}
      >
        <ArrowLeft size={20} />
        {t("back")}
      </Action>
      <div className={styles.detailCopy}>
        <p className={styles.muted}>{channel.title}</p>
        <h1>{program.title}</h1>
        <p className={styles.muted}>
          {date} · {start}–{end}
          {live && ` · ${t("liveNow")}`}
        </p>
        <p>{program.description ?? t("noDescription")}</p>
        <div className={styles.actions}>
          {live && (
            <Action
              focusId="program-live"
              tone="primary"
              onClick={() => openChannel(channel, "program-live")}
            >
              <Play size={19} fill="currentColor" />
              {t("watchLive")}
            </Action>
          )}
          {replay && (
            <Action
              focusId="program-replay"
              tone={live ? undefined : "primary"}
              onClick={() => openArchive(program, channel, "program-replay")}
            >
              <Play size={19} fill="currentColor" />
              {t(resume ? "resume" : live ? "watchFromBeginning" : "replay")}
            </Action>
          )}
        </div>
      </div>
    </main>
  );
}

function formatGuideDate(start: number, language: string) {
  return new Intl.DateTimeFormat(language, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(start);
}

function shiftGuideDate(start: number, days: number) {
  const date = new Date(start);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

export function Guide({
  provider,
  archive,
}: {
  provider: Provider;
  archive: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [windowStart, setWindowStart] = useState(
    () => Math.floor(Date.now() / HOUR) * HOUR - (archive ? 4 * HOUR : HOUR),
  );
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const items =
    channels.data?.channels.filter((channel) => !archive || channel.archive) ??
    [];
  const current =
    items.find((channel) => channel.id === selectedId) ?? items[0];
  const windowSize = archive ? 6 : 4;
  const windowEnd = windowStart + windowSize * HOUR;
  const now = Date.now();
  const percent = (time: number) =>
    (100 * (time - windowStart)) / (windowEnd - windowStart);
  const channelWindow = archive
    ? current
      ? [current]
      : []
    : items.slice(page * 8, (page + 1) * 8);
  const channelIds = channelWindow.map((channel) => channel.id);
  const schedule = useQuery({
    queryKey: ["guide", channelIds, windowStart, windowSize],
    enabled: channelIds.length > 0,
    queryFn: ({ signal }) =>
      provider.guide(
        {
          channelIds,
          start: windowStart,
          end: windowStart + windowSize * HOUR,
        },
        signal,
      ),
    staleTime: 60_000,
  });
  const date = formatGuideDate(windowStart, i18n.language);
  return (
    <div className={styles.page}>
      <h1>{t(archive ? "archive" : "guide")}</h1>
      <div className={styles.actions} data-scroll-start>
        {archive && (
          <label className={styles.field}>
            {t("selectChannel")}{" "}
            <FocusSelect
              focusId="archive-picker"
              value={current?.id ?? ""}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {items.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.title}
                </option>
              ))}
            </FocusSelect>
          </label>
        )}
        <Action
          focusId="guide-previous-day"
          onClick={() => setWindowStart((start) => shiftGuideDate(start, -1))}
        >
          {t("previousDay")}
        </Action>
        <Action
          focusId="guide-earlier"
          onClick={() => setWindowStart((start) => start - windowSize * HOUR)}
        >
          <ChevronLeft size={18} />
          {t("earlier")}
        </Action>
        <Action
          focusId="guide-now"
          onClick={() =>
            setWindowStart(
              Math.floor(Date.now() / HOUR) * HOUR -
                (archive ? 4 * HOUR : HOUR),
            )
          }
        >
          <Clock3 size={18} />
          {t("now")}
        </Action>
        <Action
          focusId="guide-later"
          onClick={() => setWindowStart((start) => start + windowSize * HOUR)}
        >
          {t("later")}
          <ChevronRight size={18} />
        </Action>
        <Action
          focusId="guide-next-day"
          onClick={() => setWindowStart((start) => shiftGuideDate(start, 1))}
        >
          {t("nextDay")}
        </Action>
      </div>
      <h2 className={styles.dateLabel} aria-live="polite">
        {date}
      </h2>
      {channels.error || schedule.error ? (
        <Status
          error={channels.error ?? schedule.error}
          retry={() =>
            void (channels.error ? channels.refetch() : schedule.refetch())
          }
        />
      ) : channels.isPending ||
        (schedule.isPending && channelIds.length > 0) ? (
        <Status loading />
      ) : !channelWindow.length ? (
        <Status />
      ) : (
        <div className={styles.guide}>
          {!archive && (
            <div className={styles.guideHead}>
              <span />
              {Array.from({ length: windowSize }, (_, index) => (
                <time key={index}>
                  {formatTime(windowStart + index * HOUR, i18n.language)}
                </time>
              ))}
            </div>
          )}
          {channelWindow.map((channel) => {
            const entries = (schedule.data ?? []).filter(
              (program) =>
                program.channelId === channel.id &&
                program.end > windowStart &&
                program.start < windowEnd,
            );
            return (
              <div
                className={archive ? styles.archiveRow : styles.guideRow}
                key={channel.id}
              >
                {!archive && (
                  <FocusButton
                    focusId={`guide-channel-${channel.id}`}
                    className={styles.guideChannel}
                    onClick={() =>
                      openChannel(channel, `guide-channel-${channel.id}`)
                    }
                  >
                    {channel.title}
                  </FocusButton>
                )}
                {entries.length ? (
                  <div className={styles.schedule} data-row>
                    {!archive && now >= windowStart && now < windowEnd && (
                      <span
                        className={styles.timeMarker}
                        style={{ left: `${percent(now)}%` }}
                        aria-hidden="true"
                      />
                    )}
                    {entries.map((program) => {
                      const id = `program-${program.id}`;
                      const live = program.start <= now && program.end > now;
                      const playable =
                        live || (program.archive && program.start < now);
                      const left = percent(
                        Math.max(program.start, windowStart),
                      );
                      const width =
                        percent(Math.min(program.end, windowEnd)) - left;
                      return (
                        <FocusButton
                          key={program.id}
                          focusId={id}
                          className={styles.program}
                          style={
                            archive
                              ? undefined
                              : { left: `${left}%`, width: `${width}%` }
                          }
                          onClick={() => {
                            if (!archive)
                              useApp
                                .getState()
                                .open(
                                  { kind: "program", program, channel },
                                  id,
                                );
                            else if (live) openChannel(channel, id);
                            else if (playable)
                              openArchive(program, channel, id);
                          }}
                          aria-disabled={archive && !playable}
                          title={program.description}
                        >
                          <small>
                            {formatTime(program.start, i18n.language)}
                            {live ? ` · ${t("liveNow")}` : ""}
                          </small>
                          <strong>{program.title}</strong>
                          {archive && playable && !live && (
                            <small>{t("replay")}</small>
                          )}
                        </FocusButton>
                      );
                    })}
                  </div>
                ) : (
                  <p>{t("noSchedule")}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!archive && items.length > 8 && (
        <div className={styles.actions}>
          <Action
            focusId="guide-channel-previous"
            disabled={!page}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("previous")}
          </Action>
          <Action
            focusId="guide-channel-next"
            disabled={(page + 1) * 8 >= items.length}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("next")}
          </Action>
        </div>
      )}
    </div>
  );
}

export function Catalogue({
  provider,
  kind,
  section,
  search,
  parentId,
  listedIds,
}: {
  provider: Provider;
  kind?: ContentKind;
  section?: Section;
  search?: string;
  parentId?: string;
  listedIds?: string[];
}) {
  const { t } = useTranslation();
  const browse =
    section === "movies" || section === "series" || section === "collections";
  const [genreId, setGenreId] = useState("");
  const [sort, setSort] = useState<CatalogueSort>("recent");
  const genres = useQuery({
    queryKey: ["catalogue-genres"],
    enabled: browse,
    queryFn: ({ signal }) => provider.genres(signal),
    staleTime: 30 * 60_000,
  });
  const query = useInfiniteQuery({
    queryKey: ["catalogue", kind, parentId, search, listedIds, genreId, sort],
    queryFn: ({ signal, pageParam }) =>
      provider.catalogue(
        {
          kind,
          parentId,
          search,
          ids: listedIds,
          page: pageParam,
          genreId: genreId || undefined,
          sort,
        },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage,
    enabled: listedIds === undefined || listedIds.length > 0,
  });
  const items = [
    ...new Map(
      query.data?.pages
        .flatMap((page) => page.items)
        .map((item) => [item.id, item]) ?? [],
    ).values(),
  ];
  const id = `item-${section ?? parentId ?? "results"}`;
  const moreId = `${id}-more`;
  const pendingPage = useRef<{
    data: typeof query.data;
    count: number;
  }>(undefined);
  useEffect(() => {
    const previous = pendingPage.current;
    if (!previous || query.isFetchingNextPage) return;
    if (query.data === previous.data && !query.isFetchNextPageError) return;
    pendingPage.current = undefined;
    if (query.isFetchNextPageError) return;
    const active = document.activeElement as HTMLElement | null;
    if (active !== document.body && active?.dataset.focusId !== moreId) return;
    const firstNew = items[previous.count];
    const next =
      firstNew ?? (!query.hasNextPage ? items[items.length - 1] : undefined);
    if (next) focusElement(`${id}-${next.id}`);
  }, [
    id,
    items,
    moreId,
    query.data,
    query.hasNextPage,
    query.isFetchingNextPage,
    query.isFetchNextPageError,
  ]);
  const loadMore = () => {
    if (query.isFetching || pendingPage.current) return;
    pendingPage.current = { data: query.data, count: items.length };
    void query.fetchNextPage();
  };
  return (
    <div className={section ? styles.page : undefined}>
      {section && <h1>{t(section)}</h1>}
      {browse && (
        <div className={styles.catalogueFilters} data-scroll-start>
          {!!genres.data?.length && (
            <label className={styles.field}>
              {t("genre")}
              <FocusSelect
                focusId={`${id}-genre`}
                value={genreId}
                onChange={(event) => setGenreId(event.target.value)}
              >
                <option value="">{t("allGenres")}</option>
                {genres.data
                  .slice()
                  .sort((first, second) =>
                    first.title.localeCompare(second.title),
                  )
                  .map((genre) => (
                    <option key={genre.id} value={genre.id}>
                      {genre.title}
                    </option>
                  ))}
              </FocusSelect>
            </label>
          )}
          <label className={styles.field}>
            {t("sort")}
            <FocusSelect
              focusId={`${id}-sort`}
              value={sort}
              onChange={(event) =>
                setSort(event.target.value === "title" ? "title" : "recent")
              }
            >
              <option value="recent">{t("recentFirst")}</option>
              <option value="title">{t("titleOrder")}</option>
            </FocusSelect>
          </label>
        </div>
      )}
      {query.isLoading || !items.length ? (
        <Status
          loading={query.isLoading}
          error={query.error}
          retry={query.error ? () => void query.refetch() : undefined}
        />
      ) : (
        <div className={`${styles.grid} ${browse ? styles.posterGrid : ""}`}>
          {items.map((item) => (
            <ContentCard
              key={item.id}
              item={item}
              poster={browse}
              id={`${id}-${item.id}`}
              onClick={() => openDetails(item, `${id}-${item.id}`)}
            />
          ))}
        </div>
      )}
      {items.length > 0 && query.error && <Status error={query.error} />}
      {query.hasNextPage && (
        <Action
          focusId={moreId}
          aria-disabled={query.isFetching}
          onClick={loadMore}
          onDown={loadMore}
        >
          {t(query.isFetchingNextPage ? "loading" : "moreResults")}
        </Action>
      )}
    </div>
  );
}

export function Search({ provider }: { provider: Provider }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [debounced, setDebounced] = useState("");
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
  });
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);
  const matchingChannels = debounced
    ? (channels.data?.channels.filter((channel) =>
        channel.title
          .toLocaleLowerCase()
          .includes(debounced.toLocaleLowerCase()),
      ) ?? [])
    : [];
  return (
    <div className={styles.page}>
      <h1>{t("search")}</h1>
      <label className={styles.field} data-scroll-start>
        {t("query")}
        <FocusInput
          focusId="search-entry"
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={50}
        />
      </label>
      {matchingChannels.length > 0 && (
        <Row title={t("live")}>
          {matchingChannels.slice(0, 12).map((channel) => (
            <ChannelCard
              channel={channel}
              key={channel.id}
              id={`search-${channel.id}`}
              onClick={() => openChannel(channel, `search-${channel.id}`)}
            />
          ))}
        </Row>
      )}
      {Array.from(debounced).length >= 3 ? (
        <Catalogue provider={provider} search={debounced} />
      ) : (
        <p className={styles.muted}>{t("queryHint")}</p>
      )}
    </div>
  );
}

export function LibraryPage({ provider }: { provider: Provider }) {
  const { t } = useTranslation();
  const { watchlist, progress } = useApp((state) => state.library);
  const favorites = useQuery({
    queryKey: ["favorites", "movie"],
    queryFn: ({ signal }) => provider.favorites("movie", signal),
  });
  return (
    <div className={styles.page}>
      <h1>{t("library")}</h1>
      {progress.length > 0 && (
        <Row title={t("continue")}>
          {progress.map((item, index) => (
            <ContentCard
              key={`${item.content.id}:${index}`}
              item={item.content}
              id={`history-${index}`}
              progress={item.position / item.duration}
              onClick={() =>
                useApp.getState().open(
                  {
                    kind: "play",
                    playback: {
                      request: item.request,
                      content: item.content,
                      resume: item.position,
                    },
                  },
                  `history-${index}`,
                )
              }
            />
          ))}
        </Row>
      )}
      {watchlist.length > 0 && (
        <div className={styles.grid}>
          {watchlist.map((item) => (
            <ContentCard
              key={item.id}
              id={`watchlist-${item.id}`}
              item={item}
              onClick={() => openDetails(item, `watchlist-${item.id}`)}
            />
          ))}
        </div>
      )}
      {favorites.data?.length ? (
        <>
          <h2>{t("favorites")}</h2>
          <Catalogue provider={provider} listedIds={favorites.data} />
        </>
      ) : favorites.error ? (
        <Status
          error={favorites.error}
          retry={() => void favorites.refetch()}
        />
      ) : (
        !watchlist.length &&
        !progress.length && <Status loading={favorites.isPending} />
      )}
    </div>
  );
}

export function Settings({
  provider,
  account,
  logout,
}: {
  provider: Provider;
  account: Account;
  logout: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [confirmClear, setConfirmClear] = useState(false);
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => provider.settings(signal),
  });
  const update = useMutation({
    mutationFn: (id: string) => provider.updateServer(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings"] }),
  });
  const signOut = useMutation({ mutationFn: logout, networkMode: "always" });
  return (
    <div className={styles.page}>
      <h1>{t("settings")}</h1>
      <section className={styles.settingsPanel} data-scroll-start>
        <h2>{t("account")}</h2>
        <p>{account.displayName}</p>
        <Action
          focusId="logout"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          {t("signOut")}
        </Action>
        {signOut.error && <Status error text={t("error_clearSignIn")} />}
      </section>
      {isFireTvNative && (
        <>
          <ScreenFit />
          <HttpPlaybackSettings />
        </>
      )}
      <section className={styles.settingsPanel}>
        <h2>{t("language")}</h2>
        <div className={styles.actions}>
          {["en", "ru"].map((locale) => (
            <Action
              key={locale}
              focusId={`lang-${locale}`}
              selected={i18n.language === locale}
              onClick={() => void i18n.changeLanguage(locale)}
            >
              {locale === "en" ? "English" : "Русский"}
            </Action>
          ))}
        </div>
      </section>
      {settings.data?.servers.length ? (
        <section className={styles.settingsPanel}>
          <h2>{t("server")}</h2>
          <div className={styles.actions}>
            {settings.data.servers.map((server) => (
              <Action
                key={server.id}
                focusId={`server-${server.id}`}
                selected={server.id === settings.data.serverId}
                disabled={update.isPending}
                onClick={() => update.mutate(server.id)}
              >
                {server.title}
              </Action>
            ))}
          </div>
          {update.error && <Status error={update.error} />}
        </section>
      ) : (
        settings.error && (
          <Status
            error={settings.error}
            retry={() => void settings.refetch()}
          />
        )
      )}
      <section className={styles.settingsPanel}>
        {confirmClear ? (
          <>
            <p>{t("clearQuestion")}</p>
            <div className={styles.actions}>
              <Action
                focusId="clear-yes"
                onClick={() => {
                  useApp.getState().clearHistory();
                  setConfirmClear(false);
                }}
              >
                {t("clear")}
              </Action>
              <Action
                focusId="clear-cancel"
                onClick={() => setConfirmClear(false)}
              >
                {t("cancel")}
              </Action>
            </div>
          </>
        ) : (
          <Action focusId="clear-history" onClick={() => setConfirmClear(true)}>
            {t("clearHistory")}
          </Action>
        )}
      </section>
    </div>
  );
}

function ScreenFit() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["screenMargin"];
  const margin = useQuery({
    queryKey: key,
    queryFn: fireTvScreen.readMargin,
    networkMode: "always",
    staleTime: Infinity,
  });
  const resize = useMutation({
    mutationFn: fireTvScreen.setMargin,
    networkMode: "always",
    onSuccess: (value) => client.setQueryData(key, value),
  });
  return (
    <section className={styles.settingsPanel}>
      <h2>{t("screenFit")}</h2>
      <p>{t("screenFitText")}</p>
      <div className={styles.actions}>
        {[5, 8, 10].map((value) => (
          <Action
            key={value}
            focusId={`screen-margin-${value}`}
            selected={margin.data === value}
            aria-pressed={margin.data === value}
            aria-disabled={resize.isPending}
            onClick={() => {
              if (!resize.isPending) resize.mutate(value);
            }}
          >
            {value}%
          </Action>
        ))}
      </div>
      {(margin.error || resize.error) && (
        <Status error={margin.error ?? resize.error} />
      )}
    </section>
  );
}

function HttpPlaybackSettings() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const approval = useQuery(fireTvHttpApproval.query);
  const saveApproval = useMutation({
    mutationFn: fireTvHttpApproval.save,
    networkMode: "always",
    onSuccess: (approved) =>
      client.setQueryData(fireTvHttpApproval.query.queryKey, approved),
  });
  const approved = approval.data === true;
  const busy = approval.isPending || saveApproval.isPending;
  const error = approval.error ?? saveApproval.error;
  return (
    <section className={styles.settingsPanel}>
      <h2>{t("httpPlayback")}</h2>
      <p>{t("httpPlaybackText")}</p>
      <Action
        focusId="remember-http-vod"
        selected={approved}
        aria-pressed={approved}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) saveApproval.mutate(!approved);
        }}
      >
        {t("rememberHttpApproval")}
      </Action>
      {error && <Status error={error} text={t("httpApprovalError")} />}
    </section>
  );
}
