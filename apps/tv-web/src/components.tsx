import {
  doesFocusableExist,
  getCurrentFocusKey,
  navigateByDirection,
  resume,
  setFocus,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import {
  CircleAlert,
  Inbox,
  LockKeyhole,
  LockKeyholeOpen,
  Play,
  RotateCw,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import {
  asErrorCode,
  programProgress,
  type Channel,
  type Content,
} from "../../../packages/provider-core";
import { appLanguages } from "./i18n";
import { useApp, type Ambient } from "./state";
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
const ButtonFocus = createContext(false);

function revealFocus(element: HTMLElement) {
  element.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (element.closest("[data-scroll-start]")) {
    const area = element.closest<HTMLElement>("[data-focus-scroll]");
    if (area) area.scrollTop = 0;
  }
}

export function cx(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(" ");
}

export function PinUnlocked() {
  const { t } = useTranslation();
  return (
    <span className={styles.pinUnlocked} role="status">
      <LockKeyholeOpen size={14} aria-hidden="true" />
      {t("pinUnlocked")}
    </span>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  focusId: string;
  selected?: boolean;
  onDown?: () => void;
  onUp?: () => void;
  onFocused?: () => void;
}
export function FocusButton({
  focusId,
  selected,
  children,
  className = "",
  onClick,
  onDown,
  onUp,
  onFocused,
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
      const move =
        direction === "down" ? onDown : direction === "up" ? onUp : undefined;
      if (!move) return true;
      move();
      return false;
    },
  });
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      data-focus-id={focusId}
      className={`${styles.focusable} ${className}`}
      data-focused={focused ? "true" : undefined}
      data-selected={selected ? "true" : undefined}
      onFocus={(event) => {
        if (getCurrentFocusKey() !== focusId) focusSelf();
        revealFocus(event.currentTarget);
        onFocused?.();
      }}
      onClick={onClick}
    >
      <ButtonFocus.Provider value={enabled && focused}>
        {children}
      </ButtonFocus.Provider>
    </button>
  );
}

export function FocusTitle({ children }: { children: string }) {
  const focused = useContext(ButtonFocus);
  const viewportRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const title = textRef.current;
    if (!focused || !viewport || !title) return;

    const measure = () => {
      const width = viewport.clientWidth;
      const overflow = title.scrollWidth - width;
      const scroll = width > 0 && overflow > 0;
      viewport.toggleAttribute("data-overflow", scroll);
      if (!scroll) return;
      viewport.style.setProperty("--title-offset", `${-overflow}px`);
      // Travel at about 40 px/s with a short hold at the end of each title.
      viewport.style.setProperty(
        "--title-duration",
        `${Math.max(1.5, overflow / 36)}s`,
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(title);
    return () => {
      observer.disconnect();
      viewport.removeAttribute("data-overflow");
    };
  }, [children, focused]);

  return (
    <span ref={viewportRef} className={styles.focusTitle}>
      <span ref={textRef}>{children}</span>
    </span>
  );
}

export function Action({
  tone = "secondary",
  round,
  className = "",
  ...props
}: ButtonProps & {
  tone?: "primary" | "secondary" | "plain";
  round?: boolean;
}) {
  return (
    <FocusButton
      {...props}
      className={cx(
        styles.action,
        styles[tone],
        round && styles.round,
        className,
      )}
    />
  );
}

/** A toggle pill; `selected` is exposed to assistive technology as pressed. */
export function Chip({ selected, ...props }: ButtonProps) {
  return (
    <FocusButton
      {...props}
      selected={selected}
      aria-pressed={Boolean(selected)}
      className={cx(styles.chip, props.className)}
    />
  );
}

export function ChipGroup({
  label,
  children,
  className,
  scrollStart,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  scrollStart?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(styles.chips, className)}
      data-scroll-start={scrollStart ? "" : undefined}
    >
      {children}
    </div>
  );
}

export function LanguagePicker() {
  const { t, i18n } = useTranslation();
  return (
    <ChipGroup label={t("language")} className={styles.languageChoices}>
      {appLanguages.map(([locale, label]) => (
        <Chip
          key={locale}
          focusId={`lang-${locale}`}
          lang={locale}
          selected={i18n.language === locale}
          onClick={() => void i18n.changeLanguage(locale)}
        >
          {label}
        </Chip>
      ))}
    </ChipGroup>
  );
}

export function FocusInput({
  focusId,
  onDown,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  focusId: string;
  onDown?: () => void;
}) {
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
        if (event.key === "ArrowDown" && onDown) {
          event.stopPropagation();
          onDown();
          return;
        }
        resume();
        navigateByDirection(event.key === "ArrowUp" ? "up" : "down", {});
      }}
    />
  );
}

function initials(label?: string) {
  if (!label) return "";
  const words = label
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
}

export function Artwork({
  item,
  kind = "content",
  eager = false,
  label,
}: {
  item: Pick<Content, "image" | "fixtureArt">;
  kind?: "content" | "channel";
  eager?: boolean;
  label?: string;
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
      className={cx(styles.art, kind === "channel" && styles.channelArt)}
      aria-hidden="true"
    >
      {item.image && (
        <img
          key={kind === "channel" ? item.image : undefined}
          src={item.image}
          alt=""
          decoding="async"
          loading={eager ? "eager" : "lazy"}
          referrerPolicy="no-referrer"
          onLoad={
            kind === "channel"
              ? (event) => {
                  event.currentTarget.dataset.loaded = "true";
                }
              : undefined
          }
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
      <div className={styles.artFallback}>{initials(label)}</div>
      {style && <div className={styles.sprite} style={style} />}
    </div>
  );
}

export function ChannelLogo({
  channel,
  className,
}: {
  channel: Pick<Channel, "image" | "fixtureArt" | "title">;
  className?: string;
}) {
  return (
    <span className={cx(styles.logo, className)}>
      <Artwork item={channel} kind="channel" label={channel.title} />
    </span>
  );
}

export function ProgressBar({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <span className={cx(styles.progress, className)} aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  );
}

function ambientFor(item: Content): Ambient {
  return {
    image: item.backdrop ?? item.image,
    art: item.fixtureArt,
  };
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
      className={cx(styles.card, poster ? styles.posterCard : styles.wideCard)}
      onClick={onClick}
      onFocused={() => useApp.getState().setAmbient(ambientFor(item))}
      data-item={item.id}
    >
      <div className={styles.cardMedia}>
        <Artwork item={item} label={item.title} />
        {item.protected && (
          <span className={styles.cardBadge}>
            <LockKeyhole size={14} aria-hidden="true" />
          </span>
        )}
        {progress !== undefined && (
          <ProgressBar value={progress} className={styles.cardProgress} />
        )}
      </div>
      <strong>
        <FocusTitle>{item.title}</FocusTitle>
      </strong>
      {(item.genre || item.year) && (
        <small>{[item.genre, item.year].filter(Boolean).join(" · ")}</small>
      )}
    </FocusButton>
  );
}

/** Re-renders the caller once a minute so live progress stays current. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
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
  const now = useMinuteClock();
  const current = channel.current;
  const left = current
    ? Math.max(1, Math.round((current.end - now) / 60_000))
    : undefined;
  return (
    <FocusButton
      focusId={id}
      className={cx(styles.card, styles.channelCard)}
      onClick={onClick}
      onFocused={() =>
        useApp.getState().setAmbient({
          image: channel.image,
          art: channel.fixtureArt,
          logo: channel.fixtureArt === undefined,
        })
      }
      data-item={channel.id}
      aria-label={`${t("watchLabel")} ${channel.title}`}
    >
      <div className={styles.cardMedia}>
        <Artwork item={channel} kind="channel" label={channel.title} />
        <div className={styles.channelShade} />
        <span className={styles.channelNumber}>
          {String(channel.number).padStart(2, "0")}
        </span>
        {channel.fixtureArt !== undefined && (
          <strong className={styles.channelName}>
            <FocusTitle>{channel.title}</FocusTitle>
          </strong>
        )}
        <span className={styles.channelPlay}>
          {channel.protected ? (
            <LockKeyhole size={14} />
          ) : (
            <Play size={14} fill="currentColor" />
          )}
        </span>
        {current && (
          <ProgressBar
            value={programProgress(current, now)}
            className={styles.cardProgress}
          />
        )}
      </div>
      <strong>
        <FocusTitle>{current?.title ?? channel.title}</FocusTitle>
      </strong>
      <small>
        <FocusTitle>
          {left !== undefined
            ? `${channel.title} · ${t("minutesLeft", { minutes: left })}`
            : channel.next
              ? `${t("next")} · ${channel.next.title}`
              : channel.title}
        </FocusTitle>
      </small>
    </FocusButton>
  );
}

function isLastCardRow(target: EventTarget, grid: HTMLDivElement) {
  const last = grid.lastElementChild;
  return (
    target instanceof HTMLButtonElement &&
    last instanceof HTMLButtonElement &&
    target.offsetTop === last.offsetTop
  );
}

export function CardGrid({
  children,
  posters,
  onEndFocus,
  loadingNextPage,
}: {
  children: ReactNode;
  posters?: boolean;
  onEndFocus?: () => void;
  loadingNextPage?: boolean;
}) {
  return (
    <div
      className={cx(styles.grid, posters && styles.posterGrid)}
      onFocus={
        onEndFocus &&
        ((event) => {
          if (isLastCardRow(event.target, event.currentTarget)) onEndFocus();
        })
      }
      onKeyDown={
        loadingNextPage
          ? (event) => {
              if (
                event.key === "ArrowDown" &&
                isLastCardRow(event.target, event.currentTarget)
              ) {
                event.preventDefault();
                event.stopPropagation();
              }
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}

export function Row({
  title,
  children,
  extra,
  live,
  posters,
  onEndFocus,
}: {
  title: string;
  children: ReactNode;
  extra?: ReactNode;
  live?: boolean;
  posters?: boolean;
  onEndFocus?: () => void;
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
        className={cx(styles.row, posters && styles.posterRow)}
        data-row
        onFocus={
          onEndFocus &&
          ((event) => {
            if (event.target === event.currentTarget.lastElementChild)
              onEndFocus();
          })
        }
      >
        {children}
      </div>
    </section>
  );
}

export function Skeleton({
  count = 6,
  posters,
  grid,
}: {
  count?: number;
  posters?: boolean;
  grid?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cx(
        grid ? styles.grid : styles.row,
        posters && (grid ? styles.posterGrid : styles.posterRow),
      )}
      role="status"
      aria-label={t("loading")}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className={cx(
            styles.card,
            styles.skeleton,
            posters ? styles.posterCard : styles.wideCard,
          )}
          aria-hidden="true"
        >
          <div className={styles.cardMedia} />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className={styles.spinnerWrap} role={label ? "status" : undefined}>
      <span className={styles.spinner} aria-hidden="true" />
      {label && <span>{label}</span>}
    </span>
  );
}

export function Status({
  error,
  focusId = "status-retry",
  retry,
  loading,
  text,
}: {
  error?: unknown;
  focusId?: string;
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
    <div
      className={cx(styles.status, error ? styles.statusError : undefined)}
      role={error ? "alert" : "status"}
    >
      <span className={styles.statusIcon} aria-hidden="true">
        {error ? (
          <CircleAlert size={20} />
        ) : loading ? (
          <span className={styles.spinner} />
        ) : (
          <Inbox size={20} />
        )}
      </span>
      <div>
        <p>{message}</p>
        {retry && (
          <Action focusId={focusId} onClick={retry}>
            <RotateCw size={17} />
            {t("retry")}
          </Action>
        )}
      </div>
    </div>
  );
}
