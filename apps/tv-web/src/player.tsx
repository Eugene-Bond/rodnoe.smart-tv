import type Hls from "hls.js";
import {
  ArrowLeft,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  Languages,
  LockKeyhole,
  Maximize,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Star,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  formatTime,
  ProviderError,
  programProgress,
  type Content,
  type Provider,
  type Stream,
} from "../../../packages/provider-core";
import { playbackKey } from "../../../packages/platform-core";
import {
  Action,
  Artwork,
  ChannelLogo,
  cx,
  FocusInput,
  focusElement,
  PinUnlocked,
  ProgressBar,
  Spinner,
  Status,
  useMinuteClock,
} from "./components";
import {
  androidPlayer,
  fireTvHttpApproval,
  isAndroidNative,
  isFireTvNative,
} from "./native";
import type { PinMemory, PinStatus } from "./pin-memory";
import { Catalogue, channelsKey, favoritesKey, MetaPills } from "./screens";
import { livePlayback, useApp, type Playback } from "./state";
import {
  chooseTrack,
  emptyTracks,
  nativeAudioTracks,
  readTracks,
  type TrackChoice,
} from "./media-tracks";
import styles from "./tv.module.css";

export function Details({
  item,
  provider,
}: {
  item: Content;
  provider: Provider;
}) {
  const { t } = useTranslation();
  const saved = useApp((state) =>
    state.library.watchlist.some((entry) => entry.id === item.id),
  );
  const resume = useApp(
    (state) =>
      state.library.progress.find(
        (entry) => entry.request.kind === "vod" && entry.request.id === item.id,
      )?.position,
  );
  const playable = item.kind === "movie" || item.kind === "episode";
  const nested = ["series", "season", "collection"].includes(item.kind);
  const queryClient = useQueryClient();
  const favorite = useQuery({
    queryKey: ["favorites", "movie"],
    enabled: item.kind === "movie",
    queryFn: ({ signal }) => provider.favorites("movie", signal),
  });
  const favoriteIds = favorite.data ?? [];
  const isFavorite = favoriteIds.includes(item.id);
  const update = useMutation({
    mutationFn: () =>
      provider.setFavorites(
        "movie",
        isFavorite
          ? favoriteIds.filter((id) => id !== item.id)
          : [...favoriteIds, item.id],
      ),
    onSuccess: (ids) => queryClient.setQueryData(["favorites", "movie"], ids),
  });
  const hasBackdrop = Boolean(item.backdrop) || item.fixtureArt !== undefined;
  const childrenTitle =
    item.kind === "series"
      ? "seasons"
      : item.kind === "season"
        ? "episodes"
        : "inCollection";
  return (
    <main className={styles.detail}>
      <div
        className={cx(styles.detailBackdrop, !hasBackdrop && styles.detailBlur)}
      >
        <Artwork item={{ ...item, image: item.backdrop ?? item.image }} eager />
      </div>
      <Action
        focusId="detail-back"
        data-scroll-start
        tone="plain"
        onClick={useApp.getState().back}
      >
        <ArrowLeft size={20} />
        {t("back")}
      </Action>
      <div className={styles.detailBody}>
        <div className={styles.detailCopy}>
          <p className={styles.eyebrow}>{t(`kind_${item.kind}`)}</p>
          <h1>{item.title}</h1>
          <MetaPills item={item} />
          {resume !== undefined && item.runtimeSeconds ? (
            <ProgressBar value={resume / item.runtimeSeconds} />
          ) : null}
          <p>{item.description ?? t("noDescription")}</p>
          <div className={styles.actions}>
            {playable && (
              <Action
                focusId="detail-watch"
                tone="primary"
                onClick={() =>
                  useApp.getState().open(
                    {
                      kind: "play",
                      playback: {
                        content: item,
                        request: { kind: "vod", id: item.id },
                        resume,
                      },
                    },
                    "detail-watch",
                  )
                }
              >
                <Play size={19} fill="currentColor" />
                {t(resume ? "resume" : "watch")}
              </Action>
            )}
            <Action
              focusId="detail-save"
              onClick={() => useApp.getState().toggleWatchlist(item)}
            >
              {saved ? <Check size={18} /> : <Plus size={18} />}
              {t(saved ? "remove" : "add")}
            </Action>
            {item.kind === "movie" && favorite.isSuccess && (
              <Action
                focusId="detail-favorite"
                disabled={update.isPending}
                onClick={() => update.mutate()}
              >
                <Star size={18} fill={isFavorite ? "currentColor" : "none"} />
                {t(isFavorite ? "removeFavorite" : "addFavorite")}
              </Action>
            )}
          </div>
          {update.error && <Status error={update.error} />}
        </div>
        {!hasBackdrop && item.image && (
          <div className={styles.detailPoster}>
            <Artwork item={item} eager label={item.title} />
          </div>
        )}
      </div>
      {nested && (
        <section className={styles.detailChildren}>
          <h2>{t(childrenTitle)}</h2>
          <Catalogue provider={provider} parentId={item.id} />
        </section>
      )}
    </main>
  );
}

function formatPlaybackTime(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function Video({
  stream,
  playback,
  retry,
  onPlaying,
}: {
  stream: Stream;
  playback: Playback;
  retry: (position?: number) => void;
  onPlaying: (playing: boolean) => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | undefined>(undefined);
  const [tracks, setTracks] = useState(emptyTracks);
  const [buffering, setBuffering] = useState(true);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(stream.url.startsWith("./demo."));
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let mounted = true;
    let release: (() => void) | undefined;
    let lastSaved = 0;
    const audio = nativeAudioTracks(video);
    const trackEvents = ["addtrack", "removetrack", "change"];
    const refreshTracks = () => setTracks(readTracks(video, hlsRef.current));
    for (const event of trackEvents) {
      video.textTracks.addEventListener(event, refreshTracks);
      audio?.addEventListener(event, refreshTracks);
    }
    const save = () =>
      useApp
        .getState()
        .saveProgress(playback, video.currentTime, video.duration);
    const updateTime = () => {
      setTime(video.currentTime);
      if (Date.now() - lastSaved > 5000 && video.currentTime > 2) {
        lastSaved = Date.now();
        save();
      }
    };
    const prepare = () => {
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      refreshTracks();
      if (
        Number.isFinite(video.duration) &&
        playback.resume &&
        playback.resume < video.duration
      )
        video.currentTime = playback.resume;
      void video.play().catch(() => undefined);
    };
    video.addEventListener("loadedmetadata", prepare);
    video.addEventListener("timeupdate", updateTime);
    video.addEventListener("pause", save);
    video.addEventListener("ended", save);
    window.addEventListener("pagehide", save);
    const isHls = stream.format === "hls";
    const mode = import.meta.env.MODE;
    const isWebOS = mode === "webos" || mode === "webos-demo";
    if (
      !isHls ||
      video.canPlayType("application/vnd.apple.mpegurl") ||
      isWebOS
    ) {
      video.src =
        isWebOS && stream.url === "./demo.webm" ? "./demo.mp4" : stream.url;
    } else {
      void import("hls.js")
        .then(({ default: Hls }) => {
          if (!mounted) return;
          if (!Hls.isSupported()) {
            setFailed(true);
            return;
          }
          const hls = new Hls({ maxBufferLength: 30 });
          hlsRef.current = hls;
          release = () => {
            hlsRef.current = undefined;
            hls.destroy();
          };
          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, refreshTracks);
          hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, refreshTracks);
          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, refreshTracks);
          hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, refreshTracks);
          hls.on(Hls.Events.ERROR, (_, error) => {
            if (error.fatal) setFailed(true);
          });
          hls.loadSource(stream.url);
          hls.attachMedia(video);
        })
        .catch(() => {
          if (mounted) setFailed(true);
        });
    }
    return () => {
      mounted = false;
      save();
      video.removeEventListener("loadedmetadata", prepare);
      video.removeEventListener("timeupdate", updateTime);
      video.removeEventListener("pause", save);
      video.removeEventListener("ended", save);
      window.removeEventListener("pagehide", save);
      for (const event of trackEvents) {
        video.textTracks.removeEventListener(event, refreshTracks);
        audio?.removeEventListener(event, refreshTracks);
      }
      release?.();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [stream, playback]);
  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setFailed(true));
    else video.pause();
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "MediaPlayPause" && !event.repeat) {
        event.preventDefault();
        toggle();
      }
      if (event.key === "MediaPlay")
        void ref.current?.play().catch(() => undefined);
      if (event.key === "MediaPause") ref.current?.pause();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  return (
    <>
      <video
        ref={ref}
        className={styles.video}
        aria-label={t("player")}
        muted={muted}
        playsInline
        preload="metadata"
        onPlay={() => {
          setPaused(false);
          onPlaying(true);
        }}
        onPause={() => {
          setPaused(true);
          onPlaying(false);
        }}
        onError={() => {
          setFailed(true);
          onPlaying(false);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
      />
      {failed && (
        <div className={styles.playerStatus}>
          <Status
            text={t("playbackError")}
            error={new ProviderError("unsupported")}
            retry={() => retry(ref.current?.currentTime)}
          />
        </div>
      )}
      {buffering && !failed && (
        <div className={styles.buffering} role="status">
          <Spinner label={t("buffering")} />
        </div>
      )}
      <div className={styles.playerControls}>
        {duration > 0 && playback.request.kind !== "live" && (
          <div className={styles.playerBar}>
            <span className={styles.playerTime}>
              {formatPlaybackTime(time)}
            </span>
            <FocusInput
              focusId="video-seek"
              className={styles.seek}
              type="range"
              aria-label={t("seek")}
              min="0"
              max={duration}
              value={Math.min(time, duration)}
              step="0.25"
              style={
                {
                  "--fill": `${(Math.min(time, duration) / duration) * 100}%`,
                } as CSSProperties
              }
              onChange={(event) => {
                if (ref.current)
                  ref.current.currentTime = Number(event.target.value);
              }}
            />
            <span className={styles.playerTime}>
              -{formatPlaybackTime(Math.max(0, duration - time))}
            </span>
          </div>
        )}
        <div className={styles.playerButtons}>
          <Action
            round
            tone="primary"
            focusId="video-toggle"
            aria-label={t(paused ? "play" : "pause")}
            onClick={toggle}
          >
            {paused ? (
              <Play size={20} fill="currentColor" />
            ) : (
              <Pause size={20} fill="currentColor" />
            )}
          </Action>
          <Action
            round
            focusId="video-volume"
            aria-label={t(muted ? "unmute" : "mute")}
            onClick={() => setMuted((value) => !value)}
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </Action>
          <span className={styles.playerSpacer} />
          {tracks.audio.length > 1 && (
            <TrackButton
              focusId="video-audio"
              label={t("audioTrack")}
              icon={<Languages size={18} />}
              choices={tracks.audio}
              value={tracks.audioId}
              onChoose={(id) => {
                if (!ref.current) return;
                chooseTrack(ref.current, "audio", id, hlsRef.current);
                setTracks(readTracks(ref.current, hlsRef.current));
              }}
            />
          )}
          {tracks.captions.length > 0 && (
            <TrackButton
              focusId="video-captions"
              label={t("captions")}
              icon={<Captions size={18} />}
              choices={[
                { id: -1, label: t("captionsOff") },
                ...tracks.captions,
              ]}
              value={tracks.captionId}
              onChoose={(id) => {
                if (!ref.current) return;
                chooseTrack(ref.current, "captions", id, hlsRef.current);
                setTracks(readTracks(ref.current, hlsRef.current));
              }}
            />
          )}
          {document.fullscreenEnabled && (
            <Action
              round
              focusId="video-fullscreen"
              aria-label={t("fullscreen")}
              onClick={() => {
                const parent = ref.current?.parentElement;
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => undefined);
                else void parent?.requestFullscreen().catch(() => undefined);
              }}
            >
              <Maximize size={20} />
            </Action>
          )}
        </div>
      </div>
    </>
  );
}

/** Cycles through the available tracks; one OK press selects the next one. */
function TrackButton({
  focusId,
  label,
  icon,
  choices,
  value,
  onChoose,
}: {
  focusId: string;
  label: string;
  icon: ReactNode;
  choices: TrackChoice[];
  value: number;
  onChoose: (id: number) => void;
}) {
  const index = choices.findIndex((choice) => choice.id === value);
  const current = choices[index];
  return (
    <Action
      focusId={focusId}
      className={styles.trackButton}
      aria-label={`${label}: ${current?.label ?? "—"}`}
      title={label}
      onClick={() => {
        const next = choices[(index + 1) % choices.length];
        if (next) onChoose(next.id);
      }}
    >
      {icon}
      <span>{current?.label ?? label}</span>
    </Action>
  );
}

interface ArchivePosition {
  offset: number;
  playWhenReady: boolean;
}

function NativeVideo({
  stream,
  playback,
  retry,
  allowLegacyVod,
  archivePosition,
}: {
  stream: Stream;
  playback: Playback;
  retry: () => void;
  allowLegacyVod: boolean;
  archivePosition?: ArchivePosition;
}) {
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let active = true;
    const position = (event: Event) => {
      const report = (
        event as CustomEvent<{ position: number; duration: number }>
      ).detail;
      const duration = archivePosition
        ? playback.content.runtimeSeconds
        : report.duration;
      if (duration)
        useApp
          .getState()
          .saveProgress(
            playback,
            report.position + (archivePosition?.offset ?? 0),
            duration,
          );
    };
    const fail = (event: Event) => {
      const { providerRejectedVod } = (
        event as CustomEvent<{ providerRejectedVod?: boolean }>
      ).detail;
      setError(
        new ProviderError(
          providerRejectedVod ? "vodProviderRejected" : "unsupported",
        ),
      );
    };
    window.addEventListener("rodnoe-progress", position);
    window.addEventListener("rodnoe-playbackError", fail);
    void androidPlayer
      .start(
        stream,
        playback.request.kind,
        archivePosition ? undefined : playback.resume,
        allowLegacyVod,
        archivePosition?.playWhenReady,
      )
      .catch((error: unknown) => {
        if (active) setError(error);
      });
    return () => {
      active = false;
      window.removeEventListener("rodnoe-progress", position);
      window.removeEventListener("rodnoe-playbackError", fail);
      androidPlayer.stop();
    };
  }, [stream, playback, allowLegacyVod, archivePosition]);
  return (
    <div className={styles.playerStatus}>
      <Status
        error={error}
        loading={!error}
        retry={error ? retry : undefined}
      />
    </div>
  );
}

export function PlayerScreen({
  playback,
  provider,
  pins,
  pinStatus,
}: {
  playback: Playback;
  provider: Provider;
  pins: PinMemory;
  pinStatus: PinStatus;
}) {
  const { t } = useTranslation();
  const [pin, setPin] = useState("");
  const pendingPin = useRef<{ pin: string; remember: boolean }>(undefined);
  const playbackPin = useRef<string>(undefined);
  const [retry, setRetry] = useState(0);
  const [current, setCurrent] = useState(playback);
  const [archivePosition, setArchivePosition] = useState<ArchivePosition>(
    () => ({ offset: Math.floor(playback.resume ?? 0), playWhenReady: true }),
  );
  const useArchiveStart = isFireTvNative && current.request.kind === "archive";
  const archiveOffset = useArchiveStart ? archivePosition.offset : 0;
  const requestKey = `${playbackKey(current.request)}:${retry}:${archiveOffset}`;
  type Resolution = {
    stream?: Stream;
    error?: unknown;
    pinRejected?: boolean;
  };
  const [resolved, setResolved] = useState<Resolution & { key: string }>();
  const result: Resolution = resolved?.key === requestKey ? resolved : {};
  const setResult = (value: Resolution) =>
    setResolved({ key: requestKey, ...value });
  const queryClient = useQueryClient();
  const approval = useQuery({
    ...fireTvHttpApproval.query,
    enabled: isFireTvNative && current.request.kind === "vod",
  });
  const saveApproval = useMutation({
    mutationFn: fireTvHttpApproval.save,
    networkMode: "always",
    onSuccess: (approved) => {
      setRetry((count) => count + 1);
      queryClient.setQueryData(fireTvHttpApproval.query.queryKey, approved);
    },
  });
  const legacyVod = result.stream?.url.startsWith("http://") === true;
  const checkingLegacyApproval = legacyVod && approval.isPending;
  const legacyApproved =
    legacyVod && approval.data === true && !saveApproval.isPending;
  const needsLegacyApproval =
    legacyVod && !checkingLegacyApproval && !legacyApproved;
  const allChannels = useQuery({
    queryKey: channelsKey,
    enabled: current.request.kind !== "vod",
    queryFn: ({ signal }) => provider.channels(signal),
    staleTime: 45_000,
  });
  const favorite = useQuery({
    queryKey: favoritesKey,
    enabled: current.request.kind === "live",
    queryFn: ({ signal }) => provider.favorites("channel", signal),
  });
  const isFavorite = favorite.data?.includes(current.request.id);
  const changeFavorite = useMutation({
    mutationFn: () =>
      provider.setFavorites(
        "channel",
        isFavorite
          ? (favorite.data ?? []).filter((id) => id !== current.request.id)
          : [...(favorite.data ?? []), current.request.id],
      ),
    onSuccess: (ids) => queryClient.setQueryData(favoritesKey, ids),
  });
  useEffect(() => {
    const controller = new AbortController();
    const request = current.request;
    const requested =
      archiveOffset && request.kind === "archive"
        ? { ...request, start: request.start + archiveOffset * 1000 }
        : request;
    const resolveStream = (pin?: string) =>
      provider.resolve(
        pin ? { ...requested, pin } : requested,
        controller.signal,
      );
    const isParental = (error: unknown) =>
      error instanceof ProviderError && error.code === "parental";
    const resolve = async () => {
      const submission = pendingPin.current;
      const explicitPin = submission?.pin ?? playbackPin.current;
      let remembered: ReturnType<PinMemory["read"]>;
      try {
        const stream = await resolveStream(explicitPin).catch(
          (error: unknown) => {
            if (controller.signal.aborted || explicitPin || !isParental(error))
              throw error;
            remembered = pins.read();
            if (!remembered) throw error;
            return resolveStream(remembered.pin);
          },
        );
        if (controller.signal.aborted) return;
        if (submission) {
          pendingPin.current = undefined;
          // A one-time unlock can resolve the same playback again after a seek or retry.
          playbackPin.current =
            submission.remember && pins.remember(submission.pin)
              ? undefined
              : submission.pin;
        }
        setResolved({ key: requestKey, stream });
      } catch (error) {
        if (controller.signal.aborted) return;
        const pinRejected =
          isParental(error) && Boolean(explicitPin || remembered);
        if (pinRejected) {
          pendingPin.current = undefined;
          playbackPin.current = undefined;
          if (remembered && pins.read() === remembered)
            void pins.forget().catch(() => undefined);
        }
        setResolved({ key: requestKey, error, pinRejected });
      }
    };
    void resolve();
    return () => controller.abort();
  }, [current, requestKey, provider, archiveOffset, pins]);

  useEffect(() => {
    if (!useArchiveStart || current.request.kind !== "archive") return;
    const { start } = current.request;
    const seek = (event: Event) => {
      const { elapsed, seconds, playWhenReady } = (
        event as CustomEvent<{
          elapsed: number;
          seconds: number;
          playWhenReady: boolean;
        }>
      ).detail;
      if (!Number.isFinite(elapsed) || !Number.isFinite(seconds)) return;
      const availableUntil = Math.min(
        current.content.runtimeSeconds ?? Infinity,
        (Date.now() - start) / 1000,
      );
      const offset = Math.max(
        0,
        Math.floor(
          Math.min(archiveOffset + elapsed + seconds, availableUntil - 1),
        ),
      );
      if (offset === archiveOffset && offset !== 0) return;
      setArchivePosition({ offset, playWhenReady });
      if (offset === archiveOffset) setRetry((count) => count + 1);
    };
    window.addEventListener("rodnoe-archiveSeek", seek);
    return () => window.removeEventListener("rodnoe-archiveSeek", seek);
  }, [useArchiveStart, archiveOffset, current]);

  const changePlayback = (next: Playback) => {
    pendingPin.current = undefined;
    playbackPin.current = undefined;
    setPin("");
    setCurrent(next);
  };
  const switchChannel = (offset: number) => {
    const channels = allChannels.data?.channels ?? [];
    if (channels.length < 2) return;
    const index = channels.findIndex(
      (channel) => channel.id === current.request.id,
    );
    const next = channels[(index + offset + channels.length) % channels.length];
    if (next) changePlayback(livePlayback(next));
  };
  const channel =
    current.request.kind === "vod"
      ? undefined
      : allChannels.data?.channels.find(
          (item) => item.id === current.request.id,
        );
  const archiveChannel =
    current.request.kind === "archive" ? channel : undefined;
  const liveProgram =
    current.request.kind === "live" ? channel?.current : undefined;
  const now = useMinuteClock();
  const { i18n } = useTranslation();

  const [playing, setPlaying] = useState(false);
  const [osdHidden, setOsdHidden] = useState(false);
  const canHide =
    playing &&
    Boolean(result.stream) &&
    !needsLegacyApproval &&
    !isAndroidNative;
  useEffect(() => {
    let hidden = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (value: boolean) => {
      hidden = !value;
      setOsdHidden(!value);
    };
    show(true);
    if (!canHide) return;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => show(false), 4000);
    };
    const wake = () => {
      if (hidden) show(true);
      schedule();
    };
    const onKey = (event: KeyboardEvent) => {
      const swallow = hidden && revealKeys.includes(event.key);
      wake();
      if (swallow) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    schedule();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousemove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, [canHide]);

  const parental =
    result.error instanceof ProviderError && result.error.code === "parental";
  const confirmation =
    result.error instanceof ProviderError && result.error.code === "confirm"
      ? result.error.confirmationId
      : undefined;
  const submitPin = (remember: boolean) => {
    if (!pin) return;
    pendingPin.current = { pin, remember };
    setRetry((count) => count + 1);
    setPin("");
  };
  const answer = (accepted: boolean) => {
    if (!confirmation || !provider.confirm) return;
    void provider.confirm(confirmation, accepted).then(
      () => {
        if (accepted) setRetry((count) => count + 1);
        else useApp.getState().back();
      },
      (error: unknown) => setResult({ error }),
    );
  };
  useEffect(() => {
    if (parental) focusElement("pin-input");
    if (needsLegacyApproval) focusElement("legacy-vod-accept");
  }, [parental, needsLegacyApproval]);
  const retryPlayback = (position?: number) => {
    if (
      current.request.kind !== "live" &&
      position &&
      Number.isFinite(position)
    ) {
      setCurrent((active) => ({ ...active, resume: position }));
    }
    setRetry((count) => count + 1);
    focusElement("player-back");
  };
  return (
    <main
      className={styles.player}
      aria-label={t("player")}
      data-osd={osdHidden ? "hidden" : undefined}
    >
      {result.stream &&
        !checkingLegacyApproval &&
        !needsLegacyApproval &&
        (isAndroidNative ? (
          <NativeVideo
            key={playbackKey(current.request)}
            stream={result.stream}
            playback={current}
            retry={retryPlayback}
            allowLegacyVod={legacyApproved}
            archivePosition={useArchiveStart ? archivePosition : undefined}
          />
        ) : (
          <Video
            key={playbackKey(current.request)}
            stream={result.stream}
            playback={current}
            retry={retryPlayback}
            onPlaying={setPlaying}
          />
        ))}
      <header className={styles.playerHead}>
        <Action
          round
          focusId="player-back"
          aria-label={t("back")}
          title={t("back")}
          onClick={() => {
            if (document.fullscreenElement)
              void document.exitFullscreen().catch(() => undefined);
            useApp.getState().back();
          }}
        >
          <ArrowLeft size={20} />
        </Action>
        {channel && <ChannelLogo channel={channel} />}
        <div className={styles.playerTitle}>
          <h1>{current.content.title}</h1>
          {liveProgram ? (
            <p className={styles.playerSub}>
              <span>{formatTime(liveProgram.start, i18n.language)}</span>
              <ProgressBar value={programProgress(liveProgram, now)} />
              <span>
                {formatTime(liveProgram.end, i18n.language)} ·{" "}
                {liveProgram.title}
              </span>
            </p>
          ) : archiveChannel ? (
            <p className={styles.playerSub}>
              {archiveChannel.title} · {t("fromArchive")}
            </p>
          ) : null}
        </div>
        {pinStatus.expiresAt && <PinUnlocked />}
        {archiveChannel && (
          <Action
            focusId="player-return-live"
            onClick={() => {
              changePlayback(livePlayback(archiveChannel));
              focusElement("player-back");
            }}
          >
            <span className={styles.liveDot} />
            {t("watchLive")}
          </Action>
        )}
        {current.request.kind === "live" && (
          <div className={styles.actions}>
            <Action
              round
              focusId="player-favorite"
              aria-label={t(isFavorite ? "removeFavorite" : "addFavorite")}
              title={t(isFavorite ? "removeFavorite" : "addFavorite")}
              disabled={!favorite.isSuccess || changeFavorite.isPending}
              onClick={() => changeFavorite.mutate()}
            >
              <Star size={19} fill={isFavorite ? "currentColor" : "none"} />
            </Action>
            <Action
              round
              focusId="player-previous"
              aria-label={t("previous")}
              title={t("previousChannel")}
              disabled={(allChannels.data?.channels.length ?? 0) < 2}
              onClick={() => switchChannel(-1)}
            >
              <ChevronLeft size={21} />
            </Action>
            <Action
              round
              focusId="player-next"
              aria-label={t("next")}
              title={t("nextChannel")}
              disabled={(allChannels.data?.channels.length ?? 0) < 2}
              onClick={() => switchChannel(1)}
            >
              <ChevronRight size={21} />
            </Action>
          </div>
        )}
      </header>
      {changeFavorite.error && (
        <div className={styles.playerStatus}>
          <Status error={changeFavorite.error} />
        </div>
      )}
      {checkingLegacyApproval && (
        <div className={styles.playerStatus}>
          <Spinner />
        </div>
      )}
      {needsLegacyApproval && (
        <div className={styles.playerStatus}>
          <div className={styles.modal}>
            <span className={styles.modalIcon}>
              <ShieldAlert size={22} />
            </span>
            <p>{t("fireTvLegacyVodNotice")}</p>
            <Action
              focusId="legacy-vod-accept"
              tone="primary"
              aria-disabled={saveApproval.isPending}
              onClick={() => {
                if (!saveApproval.isPending) saveApproval.mutate(true);
              }}
            >
              {t("playOverHttp")}
            </Action>
            {saveApproval.error && (
              <Status
                error={saveApproval.error}
                text={t("httpApprovalError")}
              />
            )}
          </div>
        </div>
      )}
      {!result.stream && (
        <div className={styles.playerStatus}>
          {parental ? (
            <form
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                submitPin(false);
              }}
              className={styles.modal}
            >
              <span className={styles.modalIcon}>
                <LockKeyhole size={22} />
              </span>
              <label className={cx(styles.field, styles.pinField)}>
                {t("parental")}
                <FocusInput
                  focusId="pin-input"
                  id="parental-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  onChange={(event) => setPin(event.target.value)}
                  onDown={pin ? () => focusElement("pin-submit") : undefined}
                  maxLength={32}
                />
              </label>
              {result.pinRejected && (
                <Status error text={t("error_parental")} />
              )}
              <Action
                focusId="pin-submit"
                type="submit"
                tone="primary"
                disabled={!pin}
                onUp={() => focusElement("pin-input")}
                onDown={
                  pinStatus.enabled
                    ? () => focusElement("pin-submit-remember")
                    : undefined
                }
              >
                {t("unlockOnce")}
              </Action>
              {pinStatus.enabled && (
                <Action
                  focusId="pin-submit-remember"
                  disabled={!pin}
                  onUp={() => focusElement("pin-submit")}
                  onClick={() => submitPin(true)}
                >
                  {t("unlockForThreeHours")}
                </Action>
              )}
            </form>
          ) : confirmation && provider.confirm ? (
            <div className={styles.modal}>
              <span className={styles.modalIcon}>
                <ShieldAlert size={22} />
              </span>
              <p>{t("confirmProvider")}</p>
              <div className={styles.actions}>
                <Action
                  focusId="provider-accept"
                  tone="primary"
                  onClick={() => answer(true)}
                >
                  {t("accept")}
                </Action>
                <Action
                  focusId="provider-decline"
                  onClick={() => answer(false)}
                >
                  {t("decline")}
                </Action>
              </div>
            </div>
          ) : result.error ? (
            <Status error={result.error} retry={retryPlayback} />
          ) : (
            <Spinner label={t("loading")} />
          )}
        </div>
      )}
    </main>
  );
}

const revealKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"];
