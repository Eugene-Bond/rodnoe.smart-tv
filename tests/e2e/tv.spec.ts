import { expect, test, type Locator, type Page } from "@playwright/test";

const nav = (page: Page, name: string) =>
  page.getByRole("complementary").getByRole("button", { name, exact: true });

async function gridColumns(items: Locator) {
  return items
    .first()
    .evaluate(
      (card) =>
        getComputedStyle(card.parentElement!).gridTemplateColumns.split(" ")
          .length,
    );
}

async function scrollIntoNextBatch(page: Page, items: Locator, count: number) {
  await expect(items).toHaveCount(count);
  const columns = await gridColumns(items);
  const lastRow = Math.floor((count - 1) / columns) * columns;
  const current = items.nth(lastRow);
  await items.nth(lastRow - columns).focus();
  await expect(items).toHaveCount(count);
  await page.keyboard.press("ArrowDown");
  await expect(current).toBeFocused();
  return { current, nextRow: items.nth(lastRow + columns) };
}

async function waitForVideo(page: Page) {
  await expect(page.locator("video")).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) => (video as HTMLVideoElement).readyState),
    )
    .toBeGreaterThan(1);
}

test("keyboard navigation opens the feature, plays locally and restores focus", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:4173/"))
      external.push(request.url());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Lighthouse at the Edge", exact: true }),
  ).toBeVisible();
  await expect(nav(page, "Home")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Watch now" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  const details = page.getByRole("button", { name: "Details", exact: true });
  await expect(details).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Back" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: "Watch now" })).toBeFocused();
  await page.keyboard.press("Enter");
  await waitForVideo(page);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) => (video as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Watch now" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(details).toBeFocused();
  expect(external).toEqual([]);
});

test("the D-pad keeps the selected item visible at Fire TV viewport size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await expect(nav(page, "Home")).toBeFocused();
  for (let index = 0; index < 8; index += 1)
    await page.keyboard.press("ArrowDown");
  await expect(nav(page, "Settings")).toBeFocused();
  await expect(nav(page, "Settings")).toBeInViewport({ ratio: 1 });
  for (let index = 0; index < 9; index += 1)
    await page.keyboard.press("ArrowUp");
  await expect(nav(page, "Search")).toBeFocused();
  await expect
    .poll(() =>
      page.getByRole("complementary").evaluate((area) => area.scrollTop),
    )
    .toBe(0);

  await nav(page, "Live TV").click();
  await page.getByRole("button", { name: "Watch Terra", exact: true }).focus();
  for (let index = 0; index < 5; index += 1)
    await page.keyboard.press("ArrowDown");
  const selectedChannel = page.locator('[data-focus-id^="live-"]:focus');
  await expect(selectedChannel).toBeInViewport({ ratio: 1 });
  const section = page.locator('[data-focus-scroll="section"]');
  expect(await section.evaluate((area) => area.scrollTop)).toBeGreaterThan(200);
  const activeFilter = page.locator('[data-focus-id^="filter-"]:focus');
  for (let index = 0; index < 9 && !(await activeFilter.count()); index += 1)
    await page.keyboard.press("ArrowUp");
  await expect(activeFilter).toBeFocused();
  await expect(page.getByRole("heading", { name: "Live TV" })).toBeInViewport({
    ratio: 1,
  });
  expect(await section.evaluate((area) => area.scrollTop)).toBe(0);
});

test("Down and OK on load more focus the first added channel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await nav(page, "Live TV").click();
  const more = page.getByRole("button", { name: "Load more" });
  const channels = page.locator('button[data-item][data-focus-id^="live-"]');
  for (const count of [24, 48]) {
    await expect(channels).toHaveCount(count);
    await more.focus();
    await expect(channels).toHaveCount(count);
    await more.press(count === 24 ? "Enter" : "ArrowDown");
    const firstNew = channels.nth(count);
    await expect(firstNew).toBeFocused();
    await expect(firstNew).toBeInViewport({ ratio: 1 });
  }
});

for (const viewport of [
  { width: 806, height: 454 },
  { width: 1440, height: 900 },
]) {
  test(`Live TV appends channels at the last focused row at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/?scenario=large");
    await nav(page, "Live TV").click();
    const channels = page.locator('button[data-item][data-focus-id^="live-"]');
    await expect(channels).toHaveCount(24);
    for (let count = 24; count <= 240; count += 24) {
      const { current, nextRow } = await scrollIntoNextBatch(
        page,
        channels,
        count,
      );
      await expect(channels).toHaveCount(Math.min(count + 24, 246));
      await expect(current).toBeFocused();
      await expect(current).toBeInViewport({ ratio: 1 });

      await page.keyboard.press("ArrowDown");
      await expect(nextRow).toBeFocused();
    }

    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(
      0,
    );
    await expect(channels).toHaveCount(246);
  });
}

test("a catalogue page and its detail view keep visible focus after scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await nav(page, "Movies").click();
  const more = page.getByRole("button", { name: "Load more" });
  const titles = page.locator(
    'button[data-item][data-focus-id^="item-movies-"]',
  );
  const { current, nextRow } = await scrollIntoNextBatch(page, titles, 24);
  await expect(titles).toHaveCount(34);
  await expect(current).toBeFocused();
  await expect(more).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(nextRow).toBeFocused();
  await expect(nextRow).toBeInViewport({ ratio: 1 });

  await nextRow.press("Enter");
  const overlay = page.locator('[data-focus-scroll="overlay"]');
  await expect(overlay.getByRole("button", { name: "Back" })).toBeFocused();
  await expect(overlay.getByRole("button", { name: "Back" })).toBeInViewport({
    ratio: 1,
  });
  await expect(overlay.getByRole("heading", { level: 1 })).toBeInViewport({
    ratio: 1,
  });
  expect(
    await overlay.evaluate((area) => [area.scrollLeft, area.scrollTop]),
  ).toEqual([0, 0]);
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([
    0, 0,
  ]);
  await page.keyboard.press("Escape");
  await expect(nextRow).toBeFocused();
  await expect(nextRow).toBeInViewport({ ratio: 1 });
});

test("live favorites, channel switching and archive playback", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "Live TV").click();
  const channel = page.getByRole("button", { name: "Watch Frontier" });
  await channel.click();
  await waitForVideo(page);
  await page.getByRole("button", { name: "Add favorite" }).click();
  await expect(
    page.getByRole("button", { name: "Remove favorite" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Metro", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(channel).toBeFocused();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(channel).toBeVisible();
  await nav(page, "TV Guide").click();
  await expect(
    page.getByRole("button", { name: "Terra", exact: true }),
  ).toBeVisible();
  await nav(page, "Archive").click();
  const program = page
    .getByRole("button", { name: /Watch from archive/ })
    .first();
  await program.click();
  await waitForVideo(page);
  const seek = page.getByRole("slider", { name: "Seek position" });
  const bar = await seek.boundingBox();
  expect(bar).not.toBeNull();
  await seek.click({ position: { x: bar!.width / 3, y: bar!.height / 2 } });
  await page.keyboard.press("Escape");
  await expect(program).toBeFocused();
  await program.click();
  await waitForVideo(page);
  expect(
    await page
      .locator("video")
      .evaluate((video) => (video as HTMLVideoElement).currentTime),
  ).toBeGreaterThan(2);
  const selectedChannel = await page
    .locator('[data-focus-id^="archive-channel-"][aria-pressed="true"]')
    .getAttribute("aria-label");
  await page.getByRole("button", { name: "Watch live" }).click();
  await waitForVideo(page);
  await expect(
    page.getByRole("heading", { name: selectedChannel!, exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(program).toBeFocused();
});

test("the guide browses dates and opens live or upcoming programme details", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "TV Guide").click();
  const date = page.getByRole("heading", { level: 2 });
  const initialDate = await date.textContent();
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(date).not.toHaveText(initialDate!);
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(date).toHaveText(initialDate!);

  const live = page.getByRole("button", { name: /Live now/ }).first();
  await live.click();
  await expect(page.getByRole("button", { name: "Back" })).toBeFocused();
  await expect(
    page
      .locator('[data-focus-scroll="overlay"]')
      .getByText("An hour of original documentary", { exact: false }),
  ).toBeVisible();
  const watch = page.getByRole("button", { name: "Watch live" });
  await watch.click();
  await waitForVideo(page);
  await page.keyboard.press("Escape");
  await expect(watch).toBeFocused();
  const beginning = page.getByRole("button", { name: "Watch from beginning" });
  await beginning.click();
  await waitForVideo(page);
  await page.keyboard.press("Escape");
  await expect(beginning).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(live).toBeFocused();

  await page.getByRole("button", { name: "Next day" }).click();
  const upcoming = page.locator('[data-focus-id^="program-"]').first();
  await upcoming.click();
  await expect(page.getByRole("button", { name: "Back" })).toBeFocused();
  await expect(watch).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Watch from archive" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(upcoming).toBeFocused();
});

test("the guide appends channel schedules from the last focused row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await nav(page, "TV Guide").click();
  const channels = page.locator(
    'button[data-focus-id^="guide-channel-"][aria-label]',
  );
  await expect(channels).toHaveCount(8);
  await channels.nth(6).focus();
  await page.keyboard.press("ArrowDown");
  await expect(channels).toHaveCount(16);
  await expect(channels.nth(7)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(channels.nth(8)).toBeFocused();

  const programme = channels
    .nth(15)
    .locator("..")
    .getByRole("button", { name: /Live now/ });
  await programme.focus();
  await expect(channels).toHaveCount(24);
  await expect(programme).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    channels
      .nth(16)
      .locator("..")
      .getByRole("button", { name: /Live now/ }),
  ).toBeFocused();
  await expect(
    channels
      .nth(23)
      .locator("..")
      .getByRole("button", { name: /Live now/ }),
  ).toBeVisible();
});

test("search appends channel results in both the shelf and the grid", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await nav(page, "Search").click();
  await page.getByRole("searchbox").fill("Terra");
  const channels = page
    .getByRole("region", { name: "Channels" })
    .locator('button[data-item][data-focus-id^="search-channel-"]');
  await expect(channels).toHaveCount(12);
  await channels.nth(10).focus();
  await page.keyboard.press("ArrowRight");
  await expect(channels).toHaveCount(24);
  await expect(channels.nth(11)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(channels.nth(12)).toBeFocused();

  await page.getByRole("button", { name: "Channels", exact: true }).click();
  const { current, nextRow } = await scrollIntoNextBatch(page, channels, 24);
  await expect(channels).toHaveCount(36);
  await expect(current).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(nextRow).toBeFocused();
});

test("search appends more video results while retaining focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/?scenario=large");
  await nav(page, "Search").click();
  await page.getByRole("searchbox").fill("Catalogue movie");
  const titles = page
    .getByRole("region", { name: "Video results" })
    .locator("button[data-item]");
  const { current, nextRow } = await scrollIntoNextBatch(page, titles, 24);
  await expect(titles).toHaveCount(28);
  await expect(current).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(nextRow).toBeFocused();
});

test("search applies provider filters instantly and restores keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/");
  await nav(page, "Search").click();
  await page.getByRole("button", { name: "Videos", exact: true }).click();
  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.focus();
  await page.keyboard.press("Enter");
  const type = page.getByRole("button", { name: /^Content type/ });
  await expect(type).toBeFocused();
  await expect(type).toBeInViewport({ ratio: 1 });
  await expect(type).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(type).toHaveCSS("outline-style", "solid");
  await expect(
    page.getByRole("region", { name: "Video filters" }).getByRole("button", {
      name: /^Release year/,
    }),
  ).toBeVisible();
  const genres = page.getByRole("button", { name: /^Genre/ });
  await page.keyboard.press("ArrowRight");
  await expect(genres).toBeFocused();
  await expect(genres).toHaveCSS("outline-style", "solid");
  await expect(type).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");
  const genrePicker = page.getByRole("group", { name: "Genre" });
  const any = genrePicker.getByRole("button", { name: "Any", exact: true });
  await expect(any).toBeFocused();
  await expect(any).toHaveCSS("outline-style", "solid");
  const done = page.getByRole("button", { name: "Done" });
  await page.keyboard.press("ArrowUp");
  await expect(done).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(any).toBeFocused();
  const adventure = genrePicker.getByRole("button", { name: "Adventure" });
  await expect(adventure).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(adventure).toBeFocused();
  await expect(adventure).toBeInViewport({ ratio: 1 });
  await expect(adventure).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(adventure.locator("svg")).toHaveCSS("visibility", "hidden");
  await page.keyboard.press("Enter");
  await expect(adventure).toHaveAttribute("aria-pressed", "true");
  await expect(adventure.locator("svg")).toHaveCSS("visibility", "visible");
  await genrePicker.getByRole("button", { name: "Documentary" }).click();
  await page.keyboard.press("Escape");
  await expect(genres).toBeFocused();
  await expect(genres).toContainText("Adventure, Documentary");
  await page.keyboard.press("Enter");
  await expect(adventure).toBeFocused();
  await page.keyboard.press("Escape");
  const country = page.getByRole("button", { name: /^Country/ });
  await country.click();
  await page.getByRole("button", { name: "Canada", exact: true }).click();
  await expect(country).toBeFocused();
  await expect(country).toContainText("Canada");
  const year = page.getByRole("button", { name: /^Release year/ });
  await year.click();
  await page.getByLabel("From year").fill("2026");
  await page.getByLabel("To year").fill("2025");
  const setYears = page.getByRole("button", { name: "Use these years" });
  await setYears.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Enter four-digit years in ascending order.",
  );
  await expect(page.getByLabel("From year")).toBeFocused();
  await page.getByLabel("From year").fill("2025");
  await setYears.click();
  await expect(year).toBeFocused();
  await expect(year).toContainText("2025");
  await page.keyboard.press("Escape");
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAccessibleName("Filters (3)");
  const active = page.getByRole("group", { name: "Active filters" });
  await expect(
    active.getByRole("button", { name: "Remove filter Country: Canada" }),
  ).toBeVisible();
  const videos = page.getByRole("region", { name: "Video results" });
  await expect(
    videos.getByRole("button", { name: /Where the Earth Rises/ }),
  ).toBeVisible();
  await expect(
    videos.getByRole("button", { name: /Lighthouse at the Edge/ }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Channels", exact: true }).click();
  await filters.click();
  await page.getByRole("button", { name: /^Audio language/ }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(filters).toBeFocused();
  const channels = page.getByRole("region", { name: "Channels" });
  await expect(
    channels.getByRole("button", { name: "Watch Terra" }),
  ).toBeVisible();
  await expect(
    channels.getByRole("button", { name: "Watch Frontier" }),
  ).toHaveCount(0);
  await page.getByRole("searchbox").fill("3");
  await expect(
    channels.getByRole("button", { name: "Watch Metro" }),
  ).toBeVisible();
  await expect(
    channels.getByRole("button", { name: "Watch Terra" }),
  ).toHaveCount(0);
  await filters.click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(filters).toHaveText("Filters");
  await expect(page.getByRole("button", { name: "Reset filters" })).toHaveCount(
    0,
  );
});

test("search shortcuts browse without typing and active filters stay removable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 806, height: 454 });
  await page.goto("/");
  await nav(page, "Search").click();
  const genres = page.getByRole("group", { name: "Browse by genre" });
  await genres.getByRole("button", { name: "Drama", exact: true }).focus();
  await page.keyboard.press("Enter");
  const drama = page.getByRole("button", {
    name: "Remove filter Genre: Drama",
  });
  await expect(drama).toBeFocused();
  await expect(genres).toHaveCount(0);
  const videos = page.getByRole("region", { name: "Video results" });
  await expect(
    videos.getByRole("button", { name: /A Quiet Shore/ }),
  ).toBeVisible();

  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.click();
  const year = page.getByRole("button", { name: /^Release year/ });
  await year.click();
  await expect(
    page.getByRole("button", { name: "Any", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "2020s", exact: true }).click();
  await expect(year).toBeFocused();
  await expect(year).toContainText("2020s");
  await page.keyboard.press("Escape");
  await expect(filters).toBeFocused();
  const decade = page.getByRole("button", {
    name: "Remove filter Release year: 2020s",
  });
  await expect(decade).toBeVisible();

  await drama.focus();
  await page.keyboard.press("Enter");
  await expect(decade).toBeFocused();
  await expect(drama).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(filters).toBeFocused();
  await expect(filters).toHaveText("Filters");
  await expect(genres).toBeVisible();
});

test("catalogue search, series episodes, resume, watchlist, and demo sign-in", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "Search").click();
  await page.getByRole("searchbox").fill("lighthouse");
  const match = page.getByRole("button", { name: /Lighthouse at the Edge/ });
  await match.click();
  await page.getByRole("button", { name: "Add to My List" }).click();
  await page.keyboard.press("Escape");
  await expect(match).toBeFocused();
  await nav(page, "My List").click();
  await expect(match).toBeVisible();
  await nav(page, "TV Series").click();
  await page.getByRole("button", { name: /Cities After Dark/ }).click();
  await page.getByRole("button", { name: "Season 1" }).click();
  await page.getByRole("button", { name: /Neon Streets/ }).click();
  await page.getByRole("button", { name: "Watch now" }).click();
  await waitForVideo(page);
  const seek = page.getByRole("slider", { name: "Seek position" });
  const bar = await seek.boundingBox();
  expect(bar).not.toBeNull();
  await seek.click({ position: { x: bar!.width / 3, y: bar!.height / 2 } });
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) => (video as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(2);
  for (let index = 0; index < 4; index += 1)
    await page.keyboard.press("Escape");
  await nav(page, "My List").click();
  await expect(
    page
      .getByRole("region", { name: "Continue watching" })
      .getByRole("button", { name: /Neon Streets/ }),
  ).toBeVisible();
  await nav(page, "Settings").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Username").fill("demo");
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(nav(page, "Home")).toBeFocused();
});

test("fixture empty, network and protected states", async ({ page }) => {
  await page.goto("/?scenario=empty");
  await expect(page.getByText("Nothing to show yet.").first()).toBeVisible();
  await page.goto("/?scenario=network");
  await expect(page.getByRole("alert").first()).toContainText(
    "Unable to reach the provider",
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Watch Studio 6" }).click();
  await expect(page.getByLabel("Parental PIN")).toBeFocused();
  await page.getByLabel("Parental PIN").fill("1234");
  await page.getByRole("button", { name: "Unlock once" }).click();
  await waitForVideo(page);
});

test("the browser reuses a timed PIN until the app reloads", async ({
  page,
}) => {
  await page.goto("/");
  const watch = page.getByRole("button", { name: "Watch Studio 6" });
  const input = page.getByLabel("Parental PIN");
  const unlocked = page
    .getByRole("status")
    .filter({ hasText: /^PIN unlocked$/ });
  await watch.click();
  await input.fill("1234");
  await page.getByRole("button", { name: "Unlock for 3 hours" }).click();
  await expect(unlocked).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(unlocked).toBeVisible();
  await watch.click();
  await waitForVideo(page);
  await page.reload();
  await watch.click();
  await expect(input).toBeFocused();
  await expect(unlocked).toHaveCount(0);
});

test("movie genres and ordering survive a details visit", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Movies").click();
  const genre = page
    .getByRole("group", { name: "Genre" })
    .getByRole("button", { name: "Documentary", exact: true });
  const sort = page
    .getByRole("group", { name: "Sort by" })
    .getByRole("button", { name: "Title (A–Z)", exact: true });
  await genre.click();
  await sort.click();
  const lighthouse = page.getByRole("button", {
    name: /Lighthouse at the Edge/,
  });
  const summit = page.getByRole("button", { name: /Where the Earth Rises/ });
  await expect(lighthouse).toBeVisible();
  await expect(summit).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Under the Break/ }),
  ).toHaveCount(0);
  await summit.click();
  await expect(
    page.getByRole("heading", { name: "Where the Earth Rises" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(genre).toHaveAttribute("aria-pressed", "true");
  await expect(sort).toHaveAttribute("aria-pressed", "true");
  await expect(summit).toBeFocused();
});

test("playback error can resolve a fresh stream", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Watch now" }).click();
  await waitForVideo(page);
  await page.locator("video").dispatchEvent("error");
  await expect(page.getByRole("alert")).toContainText(
    "The video could not play on this device.",
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await waitForVideo(page);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back" })).toBeFocused();
});

test("German and Ukrainian can be selected before and after sign-in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto("/");
  await nav(page, "Settings").click();
  const german = page.getByRole("button", { name: "Deutsch", exact: true });
  await german.focus();
  await page.keyboard.press("Enter");
  await expect(german).toBeFocused();
  await expect(german).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await nav(page, "Suche").click();
  await expect(
    page.getByRole("searchbox", { name: "Nach Titeln oder Sendern suchen" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(
    page.getByRole("heading", { name: "Lighthouse at the Edge" }),
  ).toBeVisible();
  await nav(page, "Einstellungen").click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page.getByLabel("Benutzername")).toBeFocused();
  const ukrainian = page.getByRole("button", {
    name: "Українська",
    exact: true,
  });
  await ukrainian.focus();
  await page.keyboard.press("Enter");
  await expect(ukrainian).toBeFocused();
  await expect(ukrainian).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await page.getByLabel("Ім’я користувача").fill("demo");
  await page.getByLabel("Пароль", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(nav(page, "Головна")).toBeFocused();

  await page.goto("/?scenario=network");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await expect(page.getByRole("alert").first()).toContainText(
    "Не вдалося зв’язатися з провайдером",
  );
});

test("the appearance skin applies instantly and persists on this device", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-skin", "cinema");
  await nav(page, "Settings").click();
  for (const [name, skin] of [
    ["Glass", "glass"],
    ["Bold", "bold"],
  ] as const) {
    const tile = page.getByRole("button", { name: new RegExp(`^${name}`) });
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-skin", skin);
    await nav(page, "Home").click();
    await expect(
      page.getByRole("heading", { name: "Lighthouse at the Edge" }),
    ).toBeVisible();
    await nav(page, "Settings").click();
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-skin", "bold");
  expect(errors).toEqual([]);
});

test("the navigation rail expands for the remote and keeps content reachable", async ({
  page,
}) => {
  await page.goto("/");
  const rail = page.getByRole("complementary");
  const width = () =>
    rail.evaluate((area) => area.getBoundingClientRect().width);
  await expect(nav(page, "Home")).toBeFocused();
  await expect.poll(width).toBeLessThan(100);
  await page.keyboard.press("ArrowDown");
  await expect(nav(page, "Live TV")).toBeFocused();
  await expect.poll(width).toBeGreaterThan(200);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  const watch = page.getByRole("button", { name: "Watch now" });
  await expect(watch).toBeFocused();
  await expect.poll(width).toBeLessThan(100);
  await expect(watch).toBeInViewport({ ratio: 1 });
});
