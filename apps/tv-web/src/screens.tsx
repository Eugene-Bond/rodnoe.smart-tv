import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseInfiniteQueryResult,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock3,
  Info,
  LockKeyhole,
  Play,
  RotateCcw,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Library } from "../../../packages/platform-core";
import {
  HOUR,
  formatTime,
  programProgress,
  type Account,
  type CatalogueQuery,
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
  CardGrid,
  ChannelCard,
  ChannelLogo,
  Chip,
  ChipGroup,
  ContentCard,
  cx,
  FocusButton,
  focusElement,
  FocusTitle,
  LanguagePicker,
  ProgressBar,
  Row,
  Skeleton,
  Status,
  useMinuteClock,
} from "./components";
import { fireTvHttpApproval, fireTvScreen, isFireTvNative } from "./native";
import type { PinMemory, PinStatus } from "./pin-memory";
import { setSkin, skins, useSkin } from "./skin";
import { livePlayback, useApp, type Section } from "./state";
import styles from "./tv.module.css";

export const channelsKey = ["channels"] as const;
export const favoritesKey = ["favorites", "channel"] as const;

export function openChannel(channel: Channel, focus: string) {
  useApp
    .getState()
    .open({ kind: "play", playback: livePlayback(channel) }, focus);
}

function openDetails(item: Content, focus: string) {
  useApp.getState().open({ kind: "details", item }, focus);
}

export function MetaPills({ item }: { item: Content }) {
  const { t } = useTranslation();
  const values = [
    item.year,
    item.genre,
    item.runtimeSeconds
      ? t("runtime", { minutes: Math.round(item.runtimeSeconds / 60) })
      : undefined,
  ].filter(Boolean);
  if (!values.length && !item.protected) return null;
  return (
    <div className={styles.metaPills}>
      {values.map((value) => (
        <span key={String(value)} className={styles.pill}>
          {value}
        </span>
      ))}
      {item.protected && (
        <span className={styles.pill}>
          <LockKeyhole size={13} aria-hidden="true" />
          {t("parentalShort")}
        </span>
      )}
    </div>
  );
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
            <div className={styles.heroArt}>
              <Artwork
                item={{ ...feature, image: feature.backdrop ?? feature.image }}
                eager
              />
            </div>
          ) : feature.image ? (
            <>
              <div className={styles.heroBlur}>
                <Artwork item={feature} eager />
              </div>
              <div className={styles.heroPoster}>
                <Artwork item={feature} eager label={feature.title} />
              </div>
            </>
          ) : null}
          <div className={styles.heroFade} />
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              {demo ? t("featured") : (feature.genre ?? t("movies"))}
            </p>
            <h1>{feature.title}</h1>
            <MetaPills item={feature} />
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
      <div className={cx(styles.homeShelves)}>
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
                {t("more")}{" "}
                <ChevronRight size={17} className={styles.iconAfter} />
              </Action>
            }
          >
            {channels.data.channels.slice(0, 10).map((channel) => (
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
          <section className={styles.shelf} aria-label={t("liveNow")}>
            <div className={styles.shelfHead}>
              <h2>
                <i className={styles.liveDot} />
                {t("liveNow")}
              </h2>
            </div>
            {channels.isPending ? (
              <Skeleton count={5} />
            ) : (
              <Status
                error={channels.error}
                retry={
                  channels.error && !catalogue.error
                    ? () => void channels.refetch()
                    : undefined
                }
              />
            )}
          </section>
        )}
        {progress.length > 0 && (
          <Row title={t("continue")}>
            {progress.map((item, index) => (
              <ContentCard
                key={`${item.content.id}:${index}`}
                id={`home-resume-${index}`}
                item={
                  item.request.kind === "archive"
                    ? { ...item.content, genre: t("live") }
                    : item.content
                }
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
        {catalogue.isPending && <Skeleton posters count={8} />}
        {catalogue.data && catalogue.data.items.length > 1 && (
          <Row
            title={t("latest")}
            posters
            extra={
              <Action
                focusId="home-movies-all"
                tone="plain"
                onClick={() => goto("movies")}
              >
                {t("viewAll")}{" "}
                <ChevronRight size={17} className={styles.iconAfter} />
              </Action>
            }
          >
            {catalogue.data.items
              .filter((item) => item.id !== feature?.id)
              .slice(0, 12)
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
            {series.data.items.slice(0, 12).map((item) => (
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

const livePageSize = 24;

export function Live({ provider }: { provider: Provider }) {
  const { t } = useTranslation();
  const [group, setGroup] = useState("all");
  const [limit, setLimit] = useState(livePageSize);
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
    setLimit(limit + livePageSize);
    setNextFocus(`live-${next.id}`);
  };
  const append =
    items.length > limit ? () => setLimit(limit + livePageSize) : undefined;
  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1>{t("live")}</h1>
        {channels.data && (
          <span className={styles.pageCount}>
            {t("channelsCount", { count: items.length })}
          </span>
        )}
      </div>
      <div className={styles.toolbar}>
        <ChipGroup label={t("channelGroups")} scrollStart>
          {filters.map((filter) => (
            <Chip
              key={filter.id}
              focusId={`filter-${filter.id}`}
              selected={filter.id === group}
              onClick={() => {
                setGroup(filter.id);
                setLimit(livePageSize);
                setNextFocus(undefined);
              }}
            >
              {filter.title}
            </Chip>
          ))}
        </ChipGroup>
      </div>
      {channels.isPending ? (
        <Skeleton grid count={8} />
      ) : channels.error || !items.length ? (
        <Status
          error={channels.error}
          retry={channels.error ? () => void channels.refetch() : undefined}
        />
      ) : (
        <>
          <CardGrid onEndFocus={append}>
            {items.slice(0, limit).map((channel) => (
              <ChannelCard
                channel={channel}
                key={channel.id}
                id={`live-${channel.id}`}
                onClick={() => openChannel(channel, `live-${channel.id}`)}
              />
            ))}
          </CardGrid>
          {append && (
            <Action
              focusId="more-channel"
              className={styles.loadMore}
              onClick={loadMore}
              onDown={loadMore}
            >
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
          kind: "other",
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
  const now = useMinuteClock();
  const live = program.start <= now && program.end > now;
  const replay = program.archive && program.start < now;
  const resume = useApp((state) => archivePosition(state.library, program));
  const date = formatGuideDate(program.start, i18n.language);
  const start = formatTime(program.start, i18n.language);
  const end = formatTime(program.end, i18n.language);
  return (
    <main className={styles.detail}>
      <div className={cx(styles.detailBackdrop, styles.detailBlur)}>
        <Artwork item={channel} eager />
      </div>
      <Action
        focusId="program-back"
        data-scroll-start
        tone="plain"
        onClick={useApp.getState().back}
      >
        <ArrowLeft size={20} />
        {t("back")}
      </Action>
      <div className={styles.detailBody}>
        <div className={styles.detailCopy}>
          <p className={cx(styles.eyebrow, styles.withLogo)}>
            <ChannelLogo channel={channel} />
            {channel.title}
          </p>
          <h1>{program.title}</h1>
          <div className={styles.metaPills}>
            {live && (
              <span className={cx(styles.pill, styles.livePill)}>
                {t("liveNow")}
              </span>
            )}
            <span className={cx(styles.pill, styles.capitalize)}>{date}</span>
            <span className={styles.pill}>
              {start}–{end}
            </span>
          </div>
          {live && <ProgressBar value={programProgress(program, now)} />}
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
                {live ? (
                  <RotateCcw size={18} />
                ) : (
                  <Play size={19} fill="currentColor" />
                )}
                {t(resume ? "resume" : live ? "watchFromBeginning" : "replay")}
              </Action>
            )}
          </div>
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

function startOfDay(time: number) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

type PageQuery = Pick<
  UseInfiniteQueryResult,
  | "data"
  | "fetchNextPage"
  | "hasNextPage"
  | "isFetching"
  | "isFetchingNextPage"
  | "isFetchNextPageError"
>;

function usePageNavigation(
  query: PageQuery,
  items: { id: string }[],
  focusPrefix: string,
  moreId: string,
) {
  const pendingPage = useRef<{ data: unknown; count: number }>(undefined);
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  useEffect(() => {
    const previous = pendingPage.current;
    if (!previous || isFetchingNextPage) return;
    if (data === previous.data && !isFetchNextPageError) return;
    pendingPage.current = undefined;
    const active = document.activeElement;
    if (
      active !== document.body &&
      active?.getAttribute("data-focus-id") !== moreId
    )
      return;
    const next = isFetchNextPageError
      ? undefined
      : (items[previous.count] ??
        (!hasNextPage ? items[items.length - 1] : undefined));
    focusElement(next ? `${focusPrefix}-${next.id}` : moreId);
  }, [
    data,
    focusPrefix,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    items,
    moreId,
  ]);

  const fetchNext = (moveFocus: boolean) => {
    if (!hasNextPage || query.isFetching || pendingPage.current) return;
    if (moveFocus) pendingPage.current = { data, count: items.length };
    void query.fetchNextPage({ cancelRefetch: false });
  };
  return {
    onEndFocus:
      hasNextPage && !isFetchNextPageError ? () => fetchNext(false) : undefined,
    loadMore: () => fetchNext(true),
  };
}

const guidePage = 8;
const guideMoreId = "guide-channel-more";

export function Guide({ provider }: { provider: Provider }) {
  const { t, i18n } = useTranslation();
  const initialStart = () => Math.floor(Date.now() / HOUR) * HOUR - HOUR;
  const [windowStart, setWindowStart] = useState(initialStart);
  const [preview, setPreview] = useState<{
    program?: Program;
    channel: Channel;
  }>();
  const now = useMinuteClock();
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const items = channels.data?.channels ?? [];
  const windowSize = 4;
  const windowEnd = windowStart + windowSize * HOUR;
  const percent = (time: number) =>
    (100 * (time - windowStart)) / (windowEnd - windowStart);
  const channelIds = items.map((channel) => channel.id);
  const schedule = useInfiniteQuery({
    queryKey: ["guide", channelIds, windowStart, windowSize],
    enabled: channelIds.length > 0,
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      provider.guide(
        {
          channelIds: channelIds.slice(pageParam, pageParam + guidePage),
          start: windowStart,
          end: windowEnd,
        },
        signal,
      ),
    getNextPageParam: (_last, _pages, offset) =>
      offset + guidePage < channelIds.length ? offset + guidePage : undefined,
    staleTime: 60_000,
  });
  const channelWindow = items.slice(
    0,
    (schedule.data?.pages.length ?? 0) * guidePage,
  );
  const { onEndFocus, loadMore } = usePageNavigation(
    schedule,
    channelWindow,
    "guide-channel",
    guideMoreId,
  );
  const programsByChannel = useMemo(() => {
    const result = new Map<string, Program[]>();
    for (const programs of schedule.data?.pages ?? []) {
      for (const program of programs) {
        if (program.end <= windowStart || program.start >= windowEnd) continue;
        const entries = result.get(program.channelId);
        if (entries) entries.push(program);
        else result.set(program.channelId, [program]);
      }
    }
    return result;
  }, [schedule.data, windowStart, windowEnd]);
  const programsFor = (channel: Channel) =>
    programsByChannel.get(channel.id) ?? [];
  const initialError =
    channels.error ?? (!schedule.data ? schedule.error : null);
  const shown =
    preview ??
    (channelWindow[0]
      ? {
          channel: channelWindow[0],
          program:
            programsFor(channelWindow[0]).find(
              (program) => program.start <= now && program.end > now,
            ) ?? programsFor(channelWindow[0])[0],
        }
      : undefined);
  const date = formatGuideDate(windowStart, i18n.language);
  const ticks = Array.from({ length: windowSize * 2 }, (_, index) => ({
    time: windowStart + (index * HOUR) / 2,
    full: index % 2 === 0,
  }));
  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1>{t("guide")}</h1>
      </div>
      <div className={styles.toolbar} data-scroll-start>
        <div className={styles.stepper}>
          <Action
            round
            focusId="guide-previous-day"
            aria-label={t("previousDay")}
            title={t("previousDay")}
            onClick={() => setWindowStart((start) => shiftGuideDate(start, -1))}
          >
            <ChevronsLeft size={20} />
          </Action>
          <h2 className={styles.dateLabel} aria-live="polite">
            {date}
          </h2>
          <Action
            round
            focusId="guide-next-day"
            aria-label={t("nextDay")}
            title={t("nextDay")}
            onClick={() => setWindowStart((start) => shiftGuideDate(start, 1))}
          >
            <ChevronsRight size={20} />
          </Action>
        </div>
        <span className={styles.toolbarSplit} />
        <div className={styles.stepper}>
          <Action
            focusId="guide-earlier"
            onClick={() => setWindowStart((start) => start - windowSize * HOUR)}
          >
            <ChevronLeft size={18} />
            {t("earlier")}
          </Action>
          <Action
            focusId="guide-now"
            onClick={() => setWindowStart(initialStart())}
          >
            <Clock3 size={18} />
            {t("now")}
          </Action>
          <Action
            focusId="guide-later"
            onClick={() => setWindowStart((start) => start + windowSize * HOUR)}
          >
            {t("later")}
            <ChevronRight size={18} className={styles.iconAfter} />
          </Action>
        </div>
      </div>
      {initialError ? (
        <Status
          error={initialError}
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
        <>
          <div className={styles.guideTop}>
            {shown && (
              <div className={styles.preview} aria-live="polite">
                <ChannelLogo channel={shown.channel} />
                <div className={styles.previewCopy}>
                  <h3>{shown.program?.title ?? shown.channel.title}</h3>
                  <div className={styles.previewMeta}>
                    <span>
                      {shown.channel.title}
                      {shown.program &&
                        ` · ${formatTime(shown.program.start, i18n.language)}–${formatTime(shown.program.end, i18n.language)}`}
                    </span>
                    {shown.program &&
                      shown.program.start <= now &&
                      shown.program.end > now && (
                        <ProgressBar
                          value={programProgress(shown.program, now)}
                        />
                      )}
                  </div>
                  {shown.program?.description && (
                    <p>{shown.program.description}</p>
                  )}
                </div>
              </div>
            )}
            <div className={styles.ruler} aria-hidden="true">
              {ticks.map((tick) => (
                <span
                  key={tick.time}
                  className={cx(styles.tick, !tick.full && styles.tickHalf)}
                  style={{ left: `${percent(tick.time)}%` }}
                >
                  {tick.full && formatTime(tick.time, i18n.language)}
                </span>
              ))}
              {now >= windowStart && now < windowEnd && (
                <span
                  className={styles.nowPill}
                  style={{ left: `${percent(now)}%` }}
                >
                  {formatTime(now, i18n.language)}
                </span>
              )}
            </div>
          </div>
          <div
            className={styles.guide}
            onFocus={
              onEndFocus &&
              ((event) => {
                if (
                  event.currentTarget.lastElementChild?.contains(event.target)
                )
                  onEndFocus();
              })
            }
            onKeyDown={
              schedule.isFetchingNextPage
                ? (event) => {
                    if (
                      event.key === "ArrowDown" &&
                      event.target instanceof Node &&
                      event.currentTarget.lastElementChild?.contains(
                        event.target,
                      )
                    ) {
                      event.preventDefault();
                      event.stopPropagation();
                    }
                  }
                : undefined
            }
          >
            {channelWindow.map((channel) => {
              const entries = programsFor(channel);
              return (
                <div className={styles.guideRow} key={channel.id}>
                  <FocusButton
                    focusId={`guide-channel-${channel.id}`}
                    className={styles.guideChannel}
                    aria-label={channel.title}
                    onFocused={() =>
                      setPreview({
                        channel,
                        program: entries.find(
                          (program) =>
                            program.start <= now && program.end > now,
                        ),
                      })
                    }
                    onClick={() =>
                      openChannel(channel, `guide-channel-${channel.id}`)
                    }
                  >
                    <ChannelLogo channel={channel} />
                    <span>
                      <small>{String(channel.number).padStart(2, "0")}</small>
                      <strong>
                        <FocusTitle>{channel.title}</FocusTitle>
                      </strong>
                    </span>
                  </FocusButton>
                  {entries.length ? (
                    <div className={styles.schedule} data-row>
                      {now >= windowStart && now < windowEnd && (
                        <span
                          className={styles.timeMarker}
                          style={{ left: `${percent(now)}%` }}
                          aria-hidden="true"
                        />
                      )}
                      {entries.map((program) => {
                        const id = `program-${program.id}`;
                        const live = program.start <= now && program.end > now;
                        const left = percent(
                          Math.max(program.start, windowStart),
                        );
                        const width =
                          percent(Math.min(program.end, windowEnd)) - left;
                        return (
                          <FocusButton
                            key={program.id}
                            focusId={id}
                            className={cx(
                              styles.program,
                              live && styles.programLive,
                              program.end <= now && styles.programPast,
                            )}
                            style={{
                              left: `calc(${left}% + 0.15rem)`,
                              width: `calc(${width}% - 0.3rem)`,
                            }}
                            onFocused={() => setPreview({ program, channel })}
                            onClick={() =>
                              useApp
                                .getState()
                                .open({ kind: "program", program, channel }, id)
                            }
                            title={program.description}
                          >
                            <small>
                              {formatTime(program.start, i18n.language)}
                              {live ? ` · ${t("liveNow")}` : ""}
                            </small>
                            <strong>
                              <FocusTitle>{program.title}</FocusTitle>
                            </strong>
                          </FocusButton>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.noSchedule}>{t("noSchedule")}</p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {channelWindow.length > 0 && schedule.error && (
        <Status error={schedule.error} />
      )}
      {schedule.hasNextPage && (
        <div className={styles.guidePaging}>
          <Action
            focusId={guideMoreId}
            disabled={schedule.isFetchingNextPage}
            onClick={loadMore}
            onDown={loadMore}
          >
            {t(schedule.isFetchingNextPage ? "loading" : "moreResults")}
          </Action>
        </div>
      )}
    </div>
  );
}

const archiveDays = 7;

export function Archive({ provider }: { provider: Provider }) {
  const { t, i18n } = useTranslation();
  const [selectedId, setSelectedId] = useState("");
  const [day, setDay] = useState(0);
  const now = useMinuteClock();
  const channels = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const items =
    channels.data?.channels.filter((channel) => channel.archive) ?? [];
  const current =
    items.find((channel) => channel.id === selectedId) ?? items[0];
  const dayStart = shiftGuideDate(startOfDay(now), -day);
  const dayEnd = shiftGuideDate(dayStart, 1);
  const schedule = useQuery({
    queryKey: ["guide", current ? [current.id] : [], dayStart, 24],
    enabled: Boolean(current),
    queryFn: ({ signal }) =>
      provider.guide(
        { channelIds: [current!.id], start: dayStart, end: dayEnd },
        signal,
      ),
    staleTime: 60_000,
  });
  const programs = (schedule.data ?? [])
    .filter(
      (program) =>
        program.channelId === current?.id &&
        program.start < now &&
        program.end > dayStart &&
        program.start < dayEnd,
    )
    .sort((first, second) => second.start - first.start);
  const dayLabel = (offset: number) =>
    offset === 0
      ? t("today")
      : offset === 1
        ? t("yesterday")
        : new Intl.DateTimeFormat(i18n.language, {
            weekday: "short",
            day: "numeric",
          }).format(shiftGuideDate(startOfDay(now), -offset));
  return (
    <div className={cx(styles.page, styles.archive)}>
      <div className={styles.pageHead}>
        <h1>{t("archive")}</h1>
        {current && <span className={styles.pageCount}>{current.title}</span>}
      </div>
      {channels.isPending ? (
        <Status loading />
      ) : channels.error || !current ? (
        <Status
          error={channels.error}
          retry={channels.error ? () => void channels.refetch() : undefined}
        />
      ) : (
        <div className={styles.archivePanes}>
          <div
            className={styles.archiveChannels}
            role="group"
            aria-label={t("selectChannel")}
            data-scroll-start
          >
            {items.map((channel) => (
              <FocusButton
                key={channel.id}
                focusId={`archive-channel-${channel.id}`}
                className={styles.archiveChannel}
                selected={channel.id === current.id}
                aria-pressed={channel.id === current.id}
                aria-label={channel.title}
                onClick={() => setSelectedId(channel.id)}
              >
                <ChannelLogo channel={channel} />
                <FocusTitle>{channel.title}</FocusTitle>
              </FocusButton>
            ))}
          </div>
          <div className={styles.archiveMain}>
            <ChipGroup label={t("archiveDay")} scrollStart>
              {Array.from({ length: archiveDays }, (_, offset) => (
                <Chip
                  key={offset}
                  focusId={`archive-day-${offset}`}
                  selected={offset === day}
                  onClick={() => setDay(offset)}
                >
                  {dayLabel(offset)}
                </Chip>
              ))}
            </ChipGroup>
            <div className={styles.archiveList}>
              {schedule.isPending ? (
                <Status loading />
              ) : schedule.error ? (
                <Status
                  error={schedule.error}
                  retry={() => void schedule.refetch()}
                />
              ) : !programs.length ? (
                <Status text={t("noSchedule")} />
              ) : (
                programs.map((program) => {
                  const id = `program-${program.id}`;
                  const live = program.end > now;
                  const playable = live || program.archive;
                  return (
                    <FocusButton
                      key={program.id}
                      focusId={id}
                      className={styles.archiveItem}
                      aria-disabled={!playable}
                      onClick={() => {
                        if (live) openChannel(current, id);
                        else if (playable) openArchive(program, current, id);
                      }}
                    >
                      <span className={styles.archiveTime}>
                        {formatTime(program.start, i18n.language)}
                      </span>
                      <span className={styles.archiveCopy}>
                        <strong>{program.title}</strong>
                        {program.description && <p>{program.description}</p>}
                      </span>
                      {live ? (
                        <span
                          className={cx(
                            styles.archiveBadge,
                            styles.archiveBadgeLive,
                          )}
                        >
                          {t("liveNow")}
                        </span>
                      ) : playable ? (
                        <span className={styles.archiveBadge}>
                          <Play size={12} fill="currentColor" />
                          {t("replay")}
                        </span>
                      ) : null}
                    </FocusButton>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Catalogue({
  provider,
  kind,
  section,
  filters,
  parentId,
  listedIds,
}: {
  provider: Provider;
  kind?: ContentKind;
  section?: Section;
  filters?: CatalogueQuery;
  parentId?: string;
  listedIds?: string[];
}) {
  const { t } = useTranslation();
  const browse =
    section === "movies" || section === "series" || section === "collections";
  const posters = browse || filters !== undefined;
  const [genreId, setGenreId] = useState("");
  const [sort, setSort] = useState<CatalogueSort>("recent");
  const genres = useQuery({
    queryKey: ["catalogue-genres"],
    enabled: browse,
    queryFn: ({ signal }) => provider.catalogueOptions("genre", signal),
    staleTime: 30 * 60_000,
  });
  const input: CatalogueQuery = {
    kind,
    parentId,
    ids: listedIds,
    genreIds: genreId ? [genreId] : undefined,
    sort,
    ...filters,
  };
  const query = useInfiniteQuery({
    queryKey: ["catalogue", input],
    queryFn: ({ signal, pageParam }) =>
      provider.catalogue({ ...input, page: pageParam }, signal),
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
  const { onEndFocus, loadMore } = usePageNavigation(query, items, id, moreId);
  const sortedGenres = (genres.data ?? [])
    .slice()
    .sort((first, second) => first.title.localeCompare(second.title));
  return (
    <div className={section ? styles.page : undefined}>
      {section && (
        <div className={styles.pageHead}>
          <h1>{t(section)}</h1>
        </div>
      )}
      {browse && (
        <div className={styles.toolbar} data-scroll-start>
          <ChipGroup label={t("sort")}>
            {(["recent", "title"] as const).map((value) => (
              <Chip
                key={value}
                focusId={`${id}-sort-${value}`}
                selected={sort === value}
                onClick={() => setSort(value)}
              >
                {t(value === "recent" ? "recentFirst" : "titleOrder")}
              </Chip>
            ))}
          </ChipGroup>
          {sortedGenres.length > 0 && (
            <>
              <span className={styles.toolbarSplit} />
              <ChipGroup label={t("genre")}>
                <Chip
                  focusId={`${id}-genre-all`}
                  selected={!genreId}
                  onClick={() => setGenreId("")}
                >
                  {t("allGenres")}
                </Chip>
                {sortedGenres.map((genre) => (
                  <Chip
                    key={genre.id}
                    focusId={`${id}-genre-${genre.id}`}
                    selected={genreId === genre.id}
                    onClick={() => setGenreId(genre.id)}
                  >
                    {genre.title}
                  </Chip>
                ))}
              </ChipGroup>
            </>
          )}
        </div>
      )}
      {query.isLoading ? (
        <Skeleton grid posters={posters} count={posters ? 12 : 4} />
      ) : !items.length ? (
        <Status
          text={filters && !query.error ? t("noSearchResults") : undefined}
          focusId={filters ? "search-video-retry" : undefined}
          error={query.error}
          retry={query.error ? () => void query.refetch() : undefined}
        />
      ) : (
        <CardGrid
          posters={posters}
          onEndFocus={onEndFocus}
          loadingNextPage={query.isFetchingNextPage}
        >
          {items.map((item) => (
            <ContentCard
              key={item.id}
              item={item}
              poster={posters}
              id={`${id}-${item.id}`}
              onClick={() => openDetails(item, `${id}-${item.id}`)}
            />
          ))}
        </CardGrid>
      )}
      {items.length > 0 && query.error && <Status error={query.error} />}
      {query.hasNextPage && (
        <Action
          focusId={moreId}
          className={styles.loadMore}
          disabled={query.isFetchingNextPage}
          onClick={loadMore}
          onDown={loadMore}
        >
          {t(query.isFetchingNextPage ? "loading" : "moreResults")}
        </Action>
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
      <div className={styles.pageHead}>
        <h1>{t("library")}</h1>
      </div>
      {progress.length > 0 && (
        <Row title={t("continue")}>
          {progress.map((item, index) => (
            <ContentCard
              key={`${item.content.id}:${index}`}
              item={
                item.request.kind === "archive"
                  ? { ...item.content, genre: t("live") }
                  : item.content
              }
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
        <Row title={t("watchlist")} posters>
          {watchlist.map((item) => (
            <ContentCard
              key={item.id}
              id={`watchlist-${item.id}`}
              item={item}
              poster
              onClick={() => openDetails(item, `watchlist-${item.id}`)}
            />
          ))}
        </Row>
      )}
      {favorites.data?.length ? (
        <>
          <h2 className={styles.sectionTitle}>{t("favorites")}</h2>
          <Catalogue provider={provider} listedIds={favorites.data} />
        </>
      ) : favorites.error ? (
        <Status
          error={favorites.error}
          retry={() => void favorites.refetch()}
        />
      ) : (
        !watchlist.length &&
        !progress.length &&
        (favorites.isPending ? (
          <Skeleton count={4} />
        ) : (
          <Status text={t("emptyList")} />
        ))
      )}
    </div>
  );
}

function Appearance() {
  const { t } = useTranslation();
  const skin = useSkin();
  return (
    <section className={styles.settingsSection} data-scroll-start>
      <h2>{t("appearance")}</h2>
      <p>{t("appearanceText")}</p>
      <div className={styles.skinTiles}>
        {skins.map((value) => (
          <FocusButton
            key={value}
            focusId={`skin-${value}`}
            className={styles.skinTile}
            selected={skin === value}
            aria-pressed={skin === value}
            onClick={() => setSkin(value)}
          >
            <span className={styles.skinPreview} data-preview={value}>
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              {skin === value && (
                <span className={styles.skinCheck}>
                  <Check size={14} strokeWidth={3} />
                </span>
              )}
            </span>
            <strong>{t(`skin_${value}`)}</strong>
            <small>{t(`skin_${value}Text`)}</small>
          </FocusButton>
        ))}
      </div>
    </section>
  );
}

export function Settings({
  provider,
  account,
  pins,
  pinStatus,
  logout,
}: {
  provider: Provider;
  account: Account;
  pins: PinMemory;
  pinStatus: PinStatus;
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
  const updatePin = useMutation({
    mutationFn: (enabled?: boolean) =>
      enabled === undefined ? pins.forget() : pins.setEnabled(enabled),
    networkMode: "always",
  });
  return (
    <div className={cx(styles.page, styles.settings)}>
      <div className={styles.pageHead}>
        <h1>{t("settings")}</h1>
      </div>
      <Appearance />
      <section className={styles.settingsSection}>
        <h2>{t("language")}</h2>
        <LanguagePicker />
      </section>
      {settings.data?.servers.length ? (
        <section className={styles.settingsSection}>
          <h2>{t("server")}</h2>
          <ChipGroup label={t("server")}>
            {settings.data.servers.map((server) => (
              <Chip
                key={server.id}
                focusId={`server-${server.id}`}
                selected={server.id === settings.data.serverId}
                disabled={update.isPending}
                onClick={() => update.mutate(server.id)}
              >
                {server.title}
              </Chip>
            ))}
          </ChipGroup>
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
      {isFireTvNative && (
        <>
          <ScreenFit />
          <HttpPlaybackSettings />
        </>
      )}
      <section className={styles.settingsSection}>
        <h2>{t("parental")}</h2>
        <p>{t("pinMemoryText")}</p>
        <div className={styles.actions}>
          <Chip
            focusId="remember-pin"
            selected={pinStatus.enabled}
            aria-disabled={updatePin.isPending}
            onClick={() => {
              if (!updatePin.isPending) updatePin.mutate(!pinStatus.enabled);
            }}
          >
            {pinStatus.enabled && <Check size={16} />}
            {t("rememberPin")}
          </Chip>
          <Action
            focusId="forget-pin"
            aria-disabled={updatePin.isPending}
            onClick={() => {
              if (!updatePin.isPending) updatePin.mutate(undefined);
            }}
          >
            {t("forgetPin")}
          </Action>
        </div>
        <div className={cx(styles.settingsRow, styles.muted)}>
          {pinStatus.expiresAt
            ? t("pinUnlockedUntil", {
                time: formatTime(pinStatus.expiresAt, i18n.language),
              })
            : t("pinLocked")}
        </div>
        {updatePin.error && <Status error text={t("pinClearError")} />}
      </section>
      <section className={styles.settingsSection}>
        <h2>{t("account")}</h2>
        <div className={styles.settingsRow}>
          <strong>{account.displayName}</strong>
          <Action
            focusId="logout"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            {t("signOut")}
          </Action>
        </div>
        {signOut.error && <Status error text={t("error_clearSignIn")} />}
      </section>
      <section className={styles.settingsSection}>
        <h2>{t("history")}</h2>
        {confirmClear ? (
          <>
            <p>{t("clearQuestion")}</p>
            <div className={styles.actions}>
              <Action
                focusId="clear-yes"
                tone="primary"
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
          <div className={styles.settingsRow}>
            <span className={styles.muted}>{t("historyText")}</span>
            <Action
              focusId="clear-history"
              onClick={() => setConfirmClear(true)}
            >
              {t("clearHistory")}
            </Action>
          </div>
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
    <section className={styles.settingsSection}>
      <h2>{t("screenFit")}</h2>
      <p>{t("screenFitText")}</p>
      <ChipGroup label={t("screenFit")}>
        {[5, 8, 10].map((value) => (
          <Chip
            key={value}
            focusId={`screen-margin-${value}`}
            selected={margin.data === value}
            aria-disabled={resize.isPending}
            onClick={() => {
              if (!resize.isPending) resize.mutate(value);
            }}
          >
            {value}%
          </Chip>
        ))}
      </ChipGroup>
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
    <section className={styles.settingsSection}>
      <h2>{t("httpPlayback")}</h2>
      <p>{t("httpPlaybackText")}</p>
      <Chip
        focusId="remember-http-vod"
        selected={approved}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) saveApproval.mutate(!approved);
        }}
      >
        {approved && <Check size={16} />}
        {t("rememberHttpApproval")}
      </Chip>
      {error && <Status error={error} text={t("httpApprovalError")} />}
    </section>
  );
}
