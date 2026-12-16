import { init, pause, resume } from "@noriginmedia/norigin-spatial-navigation";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Archive as ArchiveIcon,
  CalendarDays,
  Clapperboard,
  Film,
  House,
  LibraryBig,
  ListVideo,
  Search as SearchIcon,
  Settings as SettingsIcon,
  TvMinimal,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import {
  ProviderError,
  type Account,
  type Credentials,
  type Provider,
} from "../../../packages/provider-core";
import {
  createRodnoeProvider,
  normalizeRodnoeContentText,
} from "../../../packages/provider-rodnoe";
import {
  createMockProvider,
  DEMO_ACCOUNT,
  type FixtureScenario,
} from "../../../packages/test-fixtures";
import "./theme.css";
import {
  Action,
  Artwork,
  cx,
  FocusButton,
  FocusInput,
  FocusScope,
  focusElement,
  LanguagePicker,
  PinUnlocked,
  Status,
} from "./components";
import "./i18n";
import {
  androidAccess,
  androidTransport,
  isAndroidNative,
  isFireTvBuild,
  isFireTvNative,
  setNativeBackHandling,
} from "./native";
import {
  createPinMemory,
  usePinStatus,
  type PinMemory,
  type PinStatus,
} from "./pin-memory";
import { Details, PlayerScreen } from "./player";
import {
  Archive,
  Catalogue,
  Guide,
  Home,
  LibraryPage,
  Live,
  Programme,
  Settings,
} from "./screens";
import { Search } from "./search";
import { applySkin, applyViewportScale } from "./skin";
import { useApp, type Ambient, type Section } from "./state";
import styles from "./tv.module.css";

const mode = import.meta.env.MODE;
const demo =
  mode === "development" ||
  mode === "demo" ||
  mode === "webos-demo" ||
  mode === "android-demo";
const rememberAccess = isAndroidNative && !demo;
const scenarios = ["normal", "empty", "network", "expired", "large"];
const scenario =
  new URLSearchParams(location.search).get("scenario") ?? "normal";
const rodnoeProvider = createRodnoeProvider(
  isAndroidNative ? androidTransport : undefined,
  {
    allowLegacyVod: isFireTvNative,
  },
);
const provider = demo
  ? createMockProvider({
      scenario: scenarios.includes(scenario)
        ? (scenario as FixtureScenario)
        : "normal",
    })
  : rodnoeProvider;
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } },
});

const primary = [
  ["home", House],
  ["live", TvMinimal],
  ["guide", CalendarDays],
  ["archive", ArchiveIcon],
] as const;
const library = [
  ["movies", Film],
  ["series", Clapperboard],
  ["collections", LibraryBig],
  ["library", ListVideo],
] as const;

function Brand() {
  return (
    <div className={styles.brand}>
      <img
        className={styles.brandMark}
        src="./icon.png"
        width="128"
        height="128"
        alt="Rodnoe TV"
      />
      <img
        className={styles.brandWordmark}
        src="./rodnoe-wordmark.png"
        width="108"
        height="22"
        alt=""
      />
    </div>
  );
}

/** Artwork of the last focused item, faded in behind the section. */
function AmbientBackdrop() {
  const ambient = useApp((state) => state.ambient);
  const [shown, setShown] = useState<Ambient>();
  useEffect(() => {
    const timer = setTimeout(() => setShown(ambient), 250);
    return () => clearTimeout(timer);
  }, [ambient]);
  if (!shown || (!shown.image && shown.art === undefined)) return null;
  return (
    <div className={styles.ambient} aria-hidden="true">
      <div
        key={`${shown.image ?? ""}:${shown.art ?? ""}`}
        className={cx(styles.ambientLayer, shown.logo && styles.ambientLogo)}
      >
        <Artwork item={shown} />
      </div>
    </div>
  );
}

function Sidebar({ section }: { section: Section }) {
  const { t } = useTranslation();
  const goto = useApp((state) => state.goto);
  const entry = ([id, Icon]:
    | (typeof primary)[number]
    | (typeof library)[number]
    | readonly ["search", typeof SearchIcon]
    | readonly ["settings", typeof SettingsIcon]) => (
    <FocusButton
      key={id}
      focusId={`nav-${id}`}
      className={styles.navItem}
      selected={id === section}
      aria-label={t(id)}
      title={t(id)}
      data-scroll-start={id === "search" ? "" : undefined}
      aria-current={id === section ? "page" : undefined}
      onClick={() => goto(id)}
    >
      <Icon size={20} strokeWidth={1.9} />
      <span className={styles.navLabel}>{t(id)}</span>
    </FocusButton>
  );
  return (
    <aside className={styles.sidebar} data-focus-scroll>
      <Brand />
      <nav aria-label={t("browse")} className={styles.navigation}>
        {entry(["search", SearchIcon])}
        <div className={styles.navGroup}>{primary.map(entry)}</div>
        <div className={styles.navGroup}>{library.map(entry)}</div>
      </nav>
      <div className={styles.sidebarFoot}>
        {entry(["settings", SettingsIcon])}
        {demo && (
          <span className={styles.demoBadge}>
            <i />
            <span>{t("demo")}</span>
          </span>
        )}
      </div>
    </aside>
  );
}

type Access = { account: Account; pins: PinMemory; saveFailed?: boolean };

function Login({
  expired,
  onLogin,
}: {
  expired: boolean;
  onLogin: (access: Access) => void;
}) {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(rememberAccess && !expired);
  const [canRetrySaved, setCanRetrySaved] = useState(rememberAccess && expired);
  const restore = useCallback(async () => {
    setRestoring(true);
    setError(undefined);
    try {
      const saved = await androidAccess.read();
      if (!saved) {
        setCanRetrySaved(false);
        return;
      }
      try {
        const account = await rodnoeProvider.loginSaved(saved.username);
        onLogin({ account, pins: createPinMemory(saved.username, saved) });
      } catch (failure) {
        if (
          failure instanceof ProviderError &&
          failure.code === "credentials"
        ) {
          setUsername(saved.username);
          setCanRetrySaved(false);
          await androidAccess.clear();
        } else {
          setCanRetrySaved(true);
        }
        setError(failure);
      }
    } catch (failure) {
      setError(failure);
    } finally {
      setRestoring(false);
    }
  }, [onLogin]);
  useEffect(() => {
    if (rememberAccess && !expired) void restore();
  }, [expired, restore]);
  useEffect(() => {
    if (!restoring)
      focusElement(canRetrySaved ? "login-retry-saved" : "login-user");
  }, [restoring, canRetrySaved]);

  const signIn = async (credentials: Credentials) => {
    let account: Account;
    try {
      account = await provider.login(credentials);
    } catch (failure) {
      setError(failure);
      setPassword("");
      return;
    }
    if (!rememberAccess) {
      onLogin({ account, pins: createPinMemory() });
      return;
    }
    try {
      const saved = await androidAccess.saveAccount(credentials);
      onLogin({ account, pins: createPinMemory(credentials.username, saved) });
    } catch {
      onLogin({ account, pins: createPinMemory(), saveFailed: true });
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    void signIn({ username: username.trim(), password }).finally(() =>
      setBusy(false),
    );
  };
  if (restoring)
    return (
      <main className={styles.login}>
        <div className={styles.loginRestoring}>
          <Brand />
          <Status loading text={t("restoringSignIn")} />
        </div>
      </main>
    );
  return (
    <main className={styles.login}>
      <div className={styles.loginArt} aria-hidden="true">
        <img src="./art/lighthouse.webp" alt="" />
        <div className={styles.loginTagline}>
          <h2>{t("signInTagline")}</h2>
          <p>{t("signInTaglineText")}</p>
        </div>
      </div>
      <div className={styles.loginSide}>
        <form className={styles.loginPanel} onSubmit={submit}>
          <Brand />
          <h1>{t("signIn")}</h1>
          <p>{t(demo ? "demoSignIn" : "signInText")}</p>
          {expired && !error && <Status error={new ProviderError("expired")} />}
          {canRetrySaved && (
            <Action
              focusId="login-retry-saved"
              disabled={busy}
              onClick={() => void restore()}
            >
              {t("retrySavedSignIn")}
            </Action>
          )}
          <label className={styles.field}>
            {t("username")}
            <FocusInput
              focusId="login-user"
              id="login-username"
              autoComplete="username"
              maxLength={128}
              value={username}
              required
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            {t("password")}
            <FocusInput
              focusId="login-password"
              type="password"
              autoComplete="current-password"
              maxLength={256}
              value={password}
              required
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <Action
            focusId="login-submit"
            tone="primary"
            disabled={busy}
            type="submit"
          >
            {t(busy ? "loading" : "signIn")}
          </Action>
          {error ? <Status error={error} /> : null}
          <div className={styles.loginLanguage}>
            <LanguagePicker />
          </div>
        </form>
      </div>
    </main>
  );
}

function renderSection(
  section: Section,
  provider: Provider,
  { account, pins }: Access,
  pinStatus: PinStatus,
  logout: () => Promise<void>,
) {
  switch (section) {
    case "home":
      return <Home provider={provider} demo={demo} />;
    case "live":
      return <Live provider={provider} />;
    case "guide":
      return <Guide provider={provider} />;
    case "archive":
      return <Archive provider={provider} />;
    case "movies":
      return (
        <Catalogue
          key="movies"
          provider={provider}
          section="movies"
          kind="movie"
        />
      );
    case "series":
      return (
        <Catalogue
          key="series"
          provider={provider}
          section="series"
          kind="series"
        />
      );
    case "collections":
      return (
        <Catalogue
          key="collections"
          provider={provider}
          section="collections"
          kind="collection"
        />
      );
    case "library":
      return <LibraryPage provider={provider} />;
    case "search":
      return <Search provider={provider} />;
    case "settings":
      return (
        <Settings
          provider={provider}
          account={account}
          pins={pins}
          pinStatus={pinStatus}
          logout={logout}
        />
      );
  }
}

function App() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [access, setAccess] = useState<Access | undefined>(() =>
    demo ? { account: DEMO_ACCOUNT, pins: createPinMemory() } : undefined,
  );
  const pinStatus = usePinStatus(access?.pins);
  const account = access?.account;
  const sectionScroll = useRef<HTMLElement>(null);
  const [expired, setExpired] = useState(false);
  const signedIn = useCallback((next: Access) => {
    setExpired(false);
    setAccess(next);
  }, []);
  const section = useApp((state) => state.section);
  const overlays = useApp((state) => state.overlays);
  const overlay = overlays[overlays.length - 1]?.overlay;
  const focus = useApp((state) => state.focus);
  useEffect(() => {
    if (account)
      useApp
        .getState()
        .loadLibrary(
          provider.id,
          account,
          demo ? undefined : normalizeRodnoeContentText,
        );
  }, [account]);
  useEffect(() => {
    if (account) {
      focusElement(focus, `nav-${section}`);
      if (!overlay && focus === `nav-${section}` && sectionScroll.current)
        sectionScroll.current.scrollTop = 0;
      return;
    }
  }, [focus, account, overlay, section]);
  useEffect(() => {
    setNativeBackHandling(
      Boolean(overlay) || Boolean(account && section !== "home"),
    );
  }, [account, overlay, section]);
  useEffect(() => {
    const back = () => {
      if (document.fullscreenElement) return;
      const state = useApp.getState();
      if (state.overlays.length) {
        state.back();
      } else if (
        state.section !== "home" &&
        window.dispatchEvent(
          new Event("rodnoe-section-back", { cancelable: true }),
        )
      ) {
        state.back();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (!(
        event.key === "Escape" ||
        event.key === "BrowserBack" ||
        event.keyCode === 461 ||
        event.key === "Backspace"
      ))
        return;
      const element = event.target as HTMLElement | null;
      if (
        event.key === "Backspace" &&
        element?.matches("input, textarea, [contenteditable]")
      )
        return;
      if (document.fullscreenElement) return;
      const state = useApp.getState();
      if (!state.overlays.length && state.section === "home") {
        if (
          event.keyCode === 461 &&
          (mode === "webos" || mode === "webos-demo")
        ) {
          const platform = (
            window as Window & { webOS?: { platformBack(): void } }
          ).webOS;
          if (platform) platform.platformBack();
          else window.close();
        }
        return;
      }
      event.preventDefault();
      back();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("rodnoe-back", back);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("rodnoe-back", back);
    };
  }, []);
  useEffect(() => {
    if (!account || demo) return;
    return client.getQueryCache().subscribe((event) => {
      if (
        event.type !== "updated" ||
        !(event.query.state.error instanceof ProviderError) ||
        event.query.state.error.code !== "expired"
      )
        return;
      queueMicrotask(() => {
        setExpired(true);
        setAccess(undefined);
        client.clear();
        useApp.getState().reset();
        void provider.logout().catch(() => undefined);
      });
    });
  }, [account, client]);
  const logout = async () => {
    if (rememberAccess) await androidAccess.clear();
    void client.cancelQueries();
    client.clear();
    useApp.getState().reset();
    void provider.logout().catch(() => undefined);
    setAccess(undefined);
  };
  if (isFireTvBuild && !isAndroidNative)
    return (
      <main className={styles.detail}>
        <h1>Rodnoe TV</h1>
        <p role="alert">{t("fireTvWebViewUnavailable")}</p>
      </main>
    );
  if (!access) return <Login expired={expired} onLogin={signedIn} />;
  return (
    <>
      <FocusScope.Provider value={!overlay}>
        <div className={styles.shell} inert={Boolean(overlay)}>
          <AmbientBackdrop />
          <Sidebar section={section} />
          {pinStatus.expiresAt && (
            <div className={styles.pinIndicator}>
              <PinUnlocked />
            </div>
          )}
          <main
            ref={sectionScroll}
            className={styles.main}
            data-focus-scroll="section"
          >
            {access.saveFailed && <Status error text={t("error_saveSignIn")} />}
            {renderSection(section, provider, access, pinStatus, logout)}
          </main>
        </div>
      </FocusScope.Provider>
      {overlay && (
        <div
          key={overlays.length}
          className={styles.overlay}
          data-focus-scroll="overlay"
        >
          {overlay.kind === "details" && (
            <Details item={overlay.item} provider={provider} />
          )}
          {overlay.kind === "program" && (
            <Programme program={overlay.program} channel={overlay.channel} />
          )}
          {overlay.kind === "play" && (
            <PlayerScreen
              playback={overlay.playback}
              provider={provider}
              pins={access.pins}
              pinStatus={pinStatus}
            />
          )}
        </div>
      )}
    </>
  );
}

applySkin();
applyViewportScale(mode);
init({
  shouldFocusDOMNode: true,
  domNodeFocusOptions: { preventScroll: true },
  useGetBoundingClientRect: true,
  shouldUseNativeEvents: true,
});
document.addEventListener("keydown", (event) => {
  const active = event.target as HTMLElement | null;
  if (active?.matches("input, textarea, select")) return;
  if (event.key.startsWith("Arrow") || (event.key === "Enter" && event.repeat))
    event.preventDefault();
});
// The rail expands only for remote/keyboard use; pointers keep it compact.
const setInput = (input: "keys" | "pointer") => {
  if (document.documentElement.dataset.input !== input)
    document.documentElement.dataset.input = input;
};
window.addEventListener("keydown", () => setInput("keys"), true);
window.addEventListener("pointermove", () => setInput("pointer"), true);
window.addEventListener("pointerdown", () => setInput("pointer"), true);
document.addEventListener("focusin", (event) => {
  const element = event.target as HTMLElement | null;
  if (element?.matches("input, textarea, select")) pause();
  else resume();
});
document.addEventListener("focusout", (event) => {
  if ((event.target as HTMLElement | null)?.matches("input, textarea, select"))
    resume();
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>,
);
