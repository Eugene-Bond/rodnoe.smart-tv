import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Pause,
  Play,
  Star,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ProviderError,
  type Content,
  type Provider,
  type Stream,
} from "../../../packages/provider-core";
import { playbackKey } from "../../../packages/platform-core";
import {
  Action,
  Artwork,
  FocusInput,
  focusElement,
  Status,
} from "./components";
import { androidPlayer, isAndroidNative } from "./native";
import { Catalogue, channelsKey, favoritesKey } from "./screens";
import { useApp, type Playback } from "./state";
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
  return (
    <main className={styles.detail}>
      <div className={styles.detailBackdrop}>
        <Artwork item={{ ...item, image: item.backdrop ?? item.image }} eager />
      </div>
      <Action
        focusId="detail-back"
        tone="plain"
        onClick={useApp.getState().back}
      >
        <ArrowLeft size={20} />
        {t("back")}
      </Action>
      <div className={styles.detailCopy}>
        <h1>{item.title}</h1>
        <p className={styles.muted}>
          {[
            item.year,
            item.genre,
            item.runtimeSeconds &&
              t("runtime", { minutes: Math.round(item.runtimeSeconds / 60) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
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
      {nested && <Catalogue provider={provider} parentId={item.id} />}
    </main>
  );
}

function Video({ stream, playback }: { stream: Stream; playback: Playback }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLVideoElement>(null);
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
      void import("hls.js/dist/hls.light.mjs")
        .then(({ default: Hls }) => {
          if (!mounted) return;
          if (!Hls.isSupported()) {
            setFailed(true);
            return;
          }
          const hls = new Hls({ maxBufferLength: 30 });
          release = () => hls.destroy();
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
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onError={() => setFailed(true)}
      />
      {failed && (
        <div className={styles.playerStatus}>
          <Status
            text={t("playbackError")}
            error={new ProviderError("unsupported")}
          />
        </div>
      )}
      <div className={styles.playerControls}>
        <Action
          focusId="video-toggle"
          aria-label={t(paused ? "play" : "pause")}
          onClick={toggle}
        >
          {paused ? <Play size={20} /> : <Pause size={20} />}
        </Action>
        <Action
          focusId="video-volume"
          aria-label={t(muted ? "unmute" : "mute")}
          onClick={() => setMuted((value) => !value)}
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </Action>
        {duration > 0 && playback.request.kind !== "live" && (
          <FocusInput
            focusId="video-seek"
            className={styles.seek}
            type="range"
            aria-label={t("seek")}
            min="0"
            max={duration}
            value={Math.min(time, duration)}
            step="0.25"
            onChange={(event) => {
              if (ref.current)
                ref.current.currentTime = Number(event.target.value);
            }}
          />
        )}
        {document.fullscreenEnabled && (
          <Action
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
    </>
  );
}

function NativeVideo({
  stream,
  playback,
}: {
  stream: Stream;
  playback: Playback;
}) {
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let active = true;
    const position = (event: Event) => {
      const report = (
        event as CustomEvent<{ position: number; duration: number }>
      ).detail;
      useApp
        .getState()
        .saveProgress(playback, report.position, report.duration);
    };
    const fail = () => setError(new ProviderError("unsupported"));
    window.addEventListener("rodnoe-progress", position);
    window.addEventListener("rodnoe-playbackError", fail);
    void androidPlayer
      .start(stream.url, stream.format, playback.resume)
      .catch((error: unknown) => {
        if (active) setError(error);
      });
    return () => {
      active = false;
      window.removeEventListener("rodnoe-progress", position);
      window.removeEventListener("rodnoe-playbackError", fail);
      androidPlayer.stop();
    };
  }, [stream, playback]);
  return (
    <div className={styles.playerStatus}>
      <Status error={error} loading={!error} />
    </div>
  );
}

export function PlayerScreen({
  playback,
  provider,
}: {
  playback: Playback;
  provider: Provider;
}) {
  const { t } = useTranslation();
  const [pin, setPin] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [retry, setRetry] = useState(0);
  const [current, setCurrent] = useState(playback);
  const requestKey = `${playbackKey(current.request)}:${retry}:${Boolean(submitted)}`;
  const [resolved, setResolved] = useState<{
    key: string;
    stream?: Stream;
    error?: unknown;
  }>();
  const result: { stream?: Stream; error?: unknown } =
    resolved?.key === requestKey ? resolved : {};
  const setResult = (value: { stream?: Stream; error?: unknown }) =>
    setResolved({ key: requestKey, ...value });
  const queryClient = useQueryClient();
  const allChannels = useQuery({
    queryKey: channelsKey,
    enabled: current.request.kind === "live",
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
    void provider
      .resolve(
        submitted ? { ...current.request, pin: submitted } : current.request,
        controller.signal,
      )
      .then(
        (stream) => {
          if (!controller.signal.aborted)
            setResolved({ key: requestKey, stream });
        },
        (error: unknown) => {
          if (!controller.signal.aborted)
            setResolved({ key: requestKey, error });
        },
      );
    return () => controller.abort();
  }, [current, submitted, requestKey, provider]);

  const switchChannel = (offset: number) => {
    const channels = allChannels.data?.channels ?? [];
    if (channels.length < 2) return;
    const index = channels.findIndex(
      (channel) => channel.id === current.request.id,
    );
    const next = channels[(index + offset + channels.length) % channels.length];
    if (!next) return;
    setSubmitted("");
    setPin("");
    setCurrent({
      content: {
        id: next.id,
        kind: "other",
        title: next.title,
        image: next.image,
        fixtureArt: next.fixtureArt,
      },
      request: { kind: "live", id: next.id },
    });
  };

  const parental =
    result.error instanceof ProviderError && result.error.code === "parental";
  const confirmation =
    result.error instanceof ProviderError && result.error.code === "confirm"
      ? result.error.confirmationId
      : undefined;
  const submitPin = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(pin);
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
  }, [parental]);
  return (
    <main className={styles.player} aria-label={t("player")}>
      {result.stream &&
        (isAndroidNative ? (
          <NativeVideo
            key={playbackKey(current.request)}
            stream={result.stream}
            playback={current}
          />
        ) : (
          <Video
            key={playbackKey(current.request)}
            stream={result.stream}
            playback={current}
          />
        ))}
      <header className={styles.playerHead}>
        <Action
          focusId="player-back"
          tone="plain"
          onClick={() => {
            if (document.fullscreenElement)
              void document.exitFullscreen().catch(() => undefined);
            useApp.getState().back();
          }}
        >
          <ArrowLeft size={20} />
          {t("back")}
        </Action>
        <h1>{current.content.title}</h1>
        {current.request.kind === "live" && (
          <div className={styles.actions}>
            <Action
              focusId="player-favorite"
              aria-label={t(isFavorite ? "removeFavorite" : "addFavorite")}
              disabled={!favorite.isSuccess || changeFavorite.isPending}
              onClick={() => changeFavorite.mutate()}
            >
              <Star size={19} fill={isFavorite ? "currentColor" : "none"} />
            </Action>
            <Action
              focusId="player-previous"
              aria-label={t("previous")}
              disabled={(allChannels.data?.channels.length ?? 0) < 2}
              onClick={() => switchChannel(-1)}
            >
              <ChevronLeft size={21} />
            </Action>
            <Action
              focusId="player-next"
              aria-label={t("next")}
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
      {!result.stream && (
        <div className={styles.playerStatus}>
          {parental ? (
            <form onSubmit={submitPin} className={styles.pinPanel}>
              <label className={styles.field}>
                {t("parental")}
                <FocusInput
                  focusId="pin-input"
                  id="parental-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  onChange={(event) => setPin(event.target.value)}
                  maxLength={32}
                />
              </label>
              {submitted && <p role="alert">{t("error_parental")}</p>}
              <Action
                focusId="pin-submit"
                type="submit"
                tone="primary"
                disabled={!pin}
              >
                {t("unlock")}
              </Action>
            </form>
          ) : confirmation && provider.confirm ? (
            <div className={styles.pinPanel}>
              <p>{t("confirmProvider")}</p>
              <div className={styles.actions}>
                <Action focusId="provider-accept" onClick={() => answer(true)}>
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
          ) : (
            <Status
              error={result.error}
              loading={!result.error}
              retry={
                result.error
                  ? () => {
                      setRetry((count) => count + 1);
                      focusElement("player-back");
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}
    </main>
  );
}
