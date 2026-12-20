import { test, expect, type Page } from "@playwright/test";

const frontend = "http://127.0.0.1:4174";
const endpoint = "https://core.rodnoe.tv/iptv/api/v1/json/";
const fixtureLogo =
  "https://xlink.ws/iptv/core/img/ico/tv/middle/fixture-tv.png";
const programme =
  'National Cup. "Northbridge United" vs. "Westport Athletic" · Round of 16';
const movieTitle =
  "За горизонтом. Путешествие к далёким островам Тихого океана в поисках затерянного города";

async function openSubscriberHome(page: Page) {
  const commands: string[] = [];
  let insecureStreamRequested = false;
  await page.context().route("**/*", async (route) => {
    const request = route.request();
    const url = request.url();
    if (url.startsWith(`${frontend}/`)) {
      await route.continue();
      return;
    }
    if (url === fixtureLogo) {
      await route.fulfill({
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
          "base64",
        ),
      });
      return;
    }
    if (url.startsWith("http://legacy-media.example.test/"))
      insecureStreamRequested = true;
    if (!url.startsWith(endpoint)) {
      await route.abort();
      return;
    }
    const command = url.slice(endpoint.length);
    expect(request.method()).toBe("POST");
    const fields = new URLSearchParams(request.postData() ?? "");
    expect(request.headers().cookie).toBeUndefined();
    commands.push(command);
    const headers = { "Access-Control-Allow-Origin": frontend };
    if (command === "login") {
      expect(fields.get("login")).toBe("fixture-only");
      expect(fields.get("pass")).toMatch(/^[a-f\d]{32}$/);
      await route.fulfill({ headers, json: { sid: "synthetic-session" } });
      return;
    }
    expect(fields.get("sid")).toBe("synthetic-session");
    const response: Record<string, unknown> = {
      get_account_info: { account: { name: "Test subscription" } },
      get_list_movie: {
        count: 2,
        groups: [
          { id: "movie-1", title: "Subscriber movie", type: "1" },
          { id: "movie-2", title: movieTitle, type: "1" },
        ],
      },
      get_genre_movie: { groups: [] },
      get_channels_tv: {
        icons: {
          middle: "http://xlink.ws/iptv/core/img/ico/tv/middle/%ICON%.png",
        },
        channels: [
          {
            id: "channel-1",
            name: "Fixture TV",
            icon: "fixture-tv",
            epg: {
              cur: {
                begin: Math.floor(Date.now() / 1000) - 300,
                end: Math.floor(Date.now() / 1000) + 3600,
                title: programme.replace(/"/g, String.raw`\"`),
              },
            },
          },
          { id: "channel-2", name: "News" },
        ],
        groups: [],
      },
      get_url_movie: {
        url: "http://legacy-media.example.test/title?signature=fixture",
      },
    };
    await route.fulfill({
      headers,
      json: response[command] ?? { message: "OK" },
    });
  });
  await page.goto(frontend);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Username").fill("fixture-only");
  await page.getByLabel("Password").fill("fixture-only-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Subscriber movie" }),
  ).toBeVisible();
  return { commands, insecureStreamRequested: () => insecureStreamRequested };
}

test("the subscriber build calls the official API directly and displays programme titles", async ({
  page,
}) => {
  const { commands, insecureStreamRequested } = await openSubscriberHome(page);
  const channel = page.getByRole("button", { name: "Watch Fixture TV" });
  await channel.scrollIntoViewIfNeeded();
  const logo = channel.locator("img");
  await expect(logo).toHaveAttribute("src", fixtureLogo);
  await expect(logo).toHaveAttribute("data-loaded", "true");
  await expect(channel.locator("img + div")).toHaveCSS("visibility", "hidden");
  expect(commands).toEqual(
    expect.arrayContaining([
      "login",
      "get_account_info",
      "get_channels_tv",
      "get_list_movie",
    ]),
  );
  const browserStorage = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage]),
  );
  expect(browserStorage).not.toContain("synthetic-session");
  expect(browserStorage).not.toContain("fixture-only");

  await page.setViewportSize({ width: 806, height: 454 });
  const nav = page.getByRole("complementary");
  await nav.getByRole("button", { name: "Live TV", exact: true }).click();
  const longCard = page.getByRole("button", { name: "Watch Fixture TV" });
  const shortCard = page.getByRole("button", { name: "Watch News" });
  const longTitle = longCard.getByText(programme, { exact: true });
  await expect(longTitle).toHaveCSS("animation-name", "none");
  await shortCard.focus();
  await expect(
    shortCard.locator("strong").getByText("News", { exact: true }),
  ).toHaveCSS("animation-name", "none");
  await page.keyboard.press("ArrowLeft");
  await expect(longCard).toBeFocused();
  await expect(longTitle).toHaveCSS("animation-name", /scrollTitle/);
  await expect
    .poll(() =>
      longTitle.evaluate((title) => title.getBoundingClientRect().left),
    )
    .toBeLessThan(
      await longTitle.evaluate(
        (title) => title.parentElement!.getBoundingClientRect().left,
      ),
    );
  await page.keyboard.press("ArrowRight");
  await expect(shortCard).toBeFocused();
  await expect(longTitle).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("ArrowLeft");
  await expect(longCard).toBeFocused();
  await expect(longTitle).toHaveCSS("animation-name", "none");

  await nav.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Watch now" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Rodnoe.TV supplied an HTTP-only stream for this title.",
  );
  expect(commands).toContain("get_url_movie");
  expect(insecureStreamRequested()).toBe(false);
});

test("long movie titles scroll promptly and reveal the ending in Movies and Search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await openSubscriberHome(page);
  const nav = page.getByRole("complementary");
  for (const section of ["Movies", "Search"]) {
    await nav.getByRole("button", { name: section, exact: true }).click();
    if (section === "Search")
      await page.getByRole("searchbox").fill("горизонтом");
    const short = page.getByRole("button", { name: "Subscriber movie" });
    const long = page.getByRole("button", { name: movieTitle });
    const title = long.getByText(movieTitle, { exact: true });
    await short.focus();
    await page.keyboard.press("ArrowRight");
    await expect(long).toBeFocused();
    await expect(title).toHaveCSS("animation-name", /scrollTitle/);
    const travel = await title.evaluate((text) => {
      const animation = text.getAnimations()[0]!;
      animation.pause();
      const box = text.parentElement!.getBoundingClientRect();
      animation.currentTime = 900;
      const start = box.left - text.getBoundingClientRect().left;
      const { delay = 0, duration } = animation.effect!.getComputedTiming();
      animation.currentTime = delay + Number(duration);
      return { start, end: text.getBoundingClientRect().right - box.right };
    });
    expect(travel.start).toBeGreaterThan(5);
    expect(Math.abs(travel.end)).toBeLessThan(1.1);
    await page.keyboard.press("ArrowLeft");
    await expect(short).toBeFocused();
    await expect(title).toHaveCSS("transform", "none");
  }
});

test("a slow catalogue page retains focus and requests the next page once", async ({
  context,
  page,
}) => {
  const movies = Array.from({ length: 28 }, (_, index) => ({
    id: `movie-${index}`,
    type: "1",
    title: `Fixture movie ${index + 1}`,
  }));
  let releasePage!: () => void;
  const pageReady = new Promise<void>((resolve) => {
    releasePage = resolve;
  });
  let pageRequests = 0;
  await context.route(`${endpoint}**`, async (route) => {
    const request = route.request();
    const command = request.url().slice(endpoint.length);
    const fields = new URLSearchParams(request.postData() ?? "");
    const next = command === "get_list_movie" && fields.get("page") === "2";
    if (next) {
      pageRequests += 1;
      await pageReady;
    }
    const response: Record<string, unknown> = {
      login: { sid: "synthetic-session" },
      get_account_info: { account: { name: "Test subscription" } },
      get_channels_tv: { channels: [], groups: [] },
      get_genre_movie: { groups: [] },
      get_list_movie: {
        count: movies.length,
        groups: next ? movies.slice(24) : movies.slice(0, 24),
      },
    };
    await route.fulfill({
      headers: { "Access-Control-Allow-Origin": frontend },
      json: response[command] ?? { message: "OK" },
    });
  });

  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto(frontend);
  await page.getByLabel("Username").fill("fixture-only");
  await page.getByLabel("Password").fill("fixture-only-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page
    .getByRole("complementary")
    .getByRole("button", { name: "Movies" })
    .click();
  const titles = page.locator(
    'button[data-item][data-focus-id^="item-movies-"]',
  );
  await expect(titles).toHaveCount(24);
  const last = titles.nth(23);
  try {
    await last.focus();
    await expect.poll(() => pageRequests).toBe(1);
    await expect(page.getByRole("button", { name: /Loading/ })).toBeDisabled();
    await page.keyboard.press("ArrowDown");
    await expect(last).toBeFocused();
    await expect(titles).toHaveCount(24);
  } finally {
    releasePage();
  }
  await expect(titles).toHaveCount(28);
  await expect(last).toBeFocused();
  expect(pageRequests).toBe(1);
});
