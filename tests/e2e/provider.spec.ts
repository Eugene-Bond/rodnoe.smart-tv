import { test, expect } from "@playwright/test";

const frontend = "http://127.0.0.1:4174";
const endpoint = "https://core.rodnoe.tv/iptv/api/v1/json/";
const fixtureLogo =
  "https://xlink.ws/iptv/core/img/ico/tv/middle/fixture-tv.png";
const programme =
  'National Cup. "Northbridge United" vs. "Westport Athletic" · Round of 16';

test("the subscriber build calls the official API directly and displays programme titles", async ({
  context,
  page,
}) => {
  const commands: string[] = [];
  let insecureStreamRequested = false;
  await context.route("**/*", async (route) => {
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
        count: 1,
        groups: [{ id: "movie-1", title: "Subscriber movie", type: "1" }],
      },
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
  expect(insecureStreamRequested).toBe(false);
});
