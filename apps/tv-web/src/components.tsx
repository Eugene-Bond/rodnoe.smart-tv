import {
  doesFocusableExist,
  getCurrentFocusKey,
  navigateByDirection,
  resume,
  setFocus,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { ImageOff, LockKeyhole, Play, RotateCw, TvMinimal } from "lucide-react";
import {
  createContext,
  useContext,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { useTranslation } from "react-i18next";
import {
  asErrorCode,
  programProgress,
  type Channel,
  type Content,
} from "../../../packages/provider-core";
import styles from "./tv.module.css";

export function focusElement(id: string, fallback?: string) {
  const select = (key: string) =>
    document.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(key)}"]`);
  const element = select(id) ?? (fallback ? select(fallback) : undefined);
  if (element && element !== document.activeElement)
    element.focus({ preventScroll: true });
  const key = element?.dataset.focusId;
  if (key && doesFocusableExist(key) && getCurrentFocusKey() !== key)
    setFocus(key);
}

export const FocusScope = createContext(true);

function revealFocus(element: HTMLElement) {
  element.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (element.closest("[data-scroll-start]")) {
    const area = element.closest<HTMLElement>("[data-focus-scroll]");
    if (area) area.scrollTop = 0;
  }
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  focusId: string;
  selected?: boolean;
  onDown?: () => void;
}
export function FocusButton({
  focusId,
  selected,
  children,
  className = "",
  onClick,
  onDown,
  ...rest
}: ButtonProps) {
  const enabled = useContext(FocusScope);
  const { ref, focused, focusSelf } = useFocusable<
    ButtonHTMLAttributes<HTMLButtonElement>,
    HTMLButtonElement
  >({
    focusKey: focusId,
    focusable: enabled && !rest.disabled,
    onArrowPress: (direction) => {
      if (direction !== "down" || !onDown) return true;
      onDown();
      return false;
    },
  });
  return (
    <button
      ref={ref}
      {...rest}
      data-focus-id={focusId}
      className={`${styles.focusable} ${className}`}
      data-focused={focused ? "true" : undefined}
      data-selected={selected ? "true" : undefined}
      onFocus={(event) => {
        if (getCurrentFocusKey() !== focusId) focusSelf();
        revealFocus(event.currentTarget);
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Action({
  tone = "secondary",
  className = "",
  ...props
}: ButtonProps & { tone?: "primary" | "secondary" | "plain" }) {
  return (
    <FocusButton
      {...props}
      className={`${styles.action} ${styles[tone]} ${className}`}
    />
  );
}

export function FocusInput({
  focusId,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { focusId: string }) {
  const enabled = useContext(FocusScope);
  const { ref, focusSelf } = useFocusable<object, HTMLInputElement>({
    focusKey: focusId,
    focusable: enabled,
  });
  return (
    <input
      {...props}
      data-focus-id={focusId}
      ref={ref}
      onFocus={(event) => {
        if (getCurrentFocusKey() !== focusId) focusSelf();
        revealFocus(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        if (props.type === "date") return;
        event.preventDefault();
        resume();
        navigateByDirection(event.key === "ArrowUp" ? "up" : "down", {});
      }}
    />
  );
}

export function FocusSelect({
  focusId,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { focusId: string }) {
  const enabled = useContext(FocusScope);
  const { ref, focusSelf } = useFocusable<object, HTMLSelectElement>({
    focusKey: focusId,
    focusable: enabled,
  });
  return (
    <select
      {...props}
      data-focus-id={focusId}
      ref={ref}
      onFocus={(event) => {
        if (getCurrentFocusKey() !== focusId) focusSelf();
        revealFocus(event.currentTarget);
      }}
    />
  );
}

export function Artwork({
  item,
  kind = "content",
  eager = false,
}: {
  item: Pick<Content, "image" | "fixtureArt">;
  kind?: "content" | "channel";
  eager?: boolean;
}) {
  const art = item.fixtureArt;
  const style =
    art === undefined
      ? undefined
      : ({
          "--sprite-x": `${(art % 3) * 50}%`,
          "--sprite-y": `${Math.floor(art / 3) * 100}%`,
        } as CSSProperties);
  return (
    <div
      className={`${styles.art} ${kind === "channel" ? styles.channelArt : ""}`}
      aria-hidden="true"
    >
      {item.image && (
        <img
          src={item.image}
          alt=""
          decoding="async"
          loading={eager ? "eager" : "lazy"}
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
      {style && <div className={styles.sprite} style={style} />}
      <div className={styles.artFallback}>
        {kind === "channel" ? <TvMinimal size={30} /> : <ImageOff size={28} />}
      </div>
    </div>
  );
}

export function ContentCard({
  item,
  id,
  onClick,
  progress,
  poster,
}: {
  item: Content;
  id: string;
  onClick: () => void;
  progress?: number;
  poster?: boolean;
}) {
  return (
    <FocusButton
      focusId={id}
      className={`${styles.card} ${poster ? styles.posterCard : ""}`}
      onClick={onClick}
      data-item={item.id}
    >
      <div className={styles.cardMedia}>
        <Artwork item={item} />
        {item.protected && (
          <LockKeyhole className={styles.cardLock} size={16} />
        )}
        {progress !== undefined && (
          <span className={styles.cardProgress}>
            <span style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </div>
      <strong>{item.title}</strong>
      {(item.genre || item.year) && (
        <small>{[item.genre, item.year].filter(Boolean).join(" · ")}</small>
      )}
    </FocusButton>
  );
}

export function ChannelCard({
  channel,
  id,
  onClick,
}: {
  channel: Channel;
  id: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FocusButton
      focusId={id}
      className={`${styles.card} ${styles.channelCard}`}
      onClick={onClick}
      data-item={channel.id}
      aria-label={`${t("watchLabel")} ${channel.title}`}
    >
      <div className={styles.cardMedia}>
        <Artwork item={channel} kind="channel" />
        <div className={styles.channelOverlay}>
          <span className={styles.channelNumber}>
            {String(channel.number).padStart(2, "0")}
          </span>
          <strong>{channel.title}</strong>
        </div>
        <span className={styles.channelPlay}>
          {channel.protected ? (
            <LockKeyhole size={15} />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </span>
        {channel.current && (
          <span className={styles.cardProgress}>
            <span
              style={{
                width: `${programProgress(channel.current, Date.now()) * 100}%`,
              }}
            />
          </span>
        )}
      </div>
      <strong>{channel.current?.title ?? channel.title}</strong>
      {channel.next && (
        <small>
          {t("next")} · {channel.next.title}
        </small>
      )}
    </FocusButton>
  );
}

export function Row({
  title,
  children,
  extra,
  live,
  posters,
}: {
  title: string;
  children: ReactNode;
  extra?: ReactNode;
  live?: boolean;
  posters?: boolean;
}) {
  return (
    <section className={styles.shelf} aria-label={title}>
      <div className={styles.shelfHead}>
        <h2>
          {live && <i className={styles.liveDot} />}
          {title}
        </h2>
        {extra}
      </div>
      <div
        className={`${styles.row} ${posters ? styles.posterRow : ""}`}
        data-row
      >
        {children}
      </div>
    </section>
  );
}

export function Status({
  error,
  retry,
  loading,
  text,
}: {
  error?: unknown;
  retry?: () => void;
  loading?: boolean;
  text?: string;
}) {
  const { t } = useTranslation();
  const code = error ? asErrorCode(error) : undefined;
  const message =
    text ??
    (code
      ? t(
          code === "network" && import.meta.env.MODE === "provider"
            ? "error_browserNetwork"
            : `error_${code}`,
        )
      : t(loading ? "loading" : "empty"));
  return (
    <div className={styles.status} role={error ? "alert" : "status"}>
      <p>{message}</p>
      {retry && (
        <Action focusId="status-retry" onClick={retry}>
          <RotateCw size={17} />
          {t("retry")}
        </Action>
      )}
    </div>
  );
}
