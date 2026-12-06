import { test, expect } from "@playwright/test";

const frontend = "http://127.0.0.1:4174";
const endpoint = "https://core.file-teleport.com/iptv/api/v1/json/";

test("standalone subscriber build calls the official API directly using a session parameter", async ({
  context,
  page,
}) => {
  const commands: string[] = [];
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = request.url();
    if (url.startsWith(`${frontend}/`)) {
      await route.continue();
      return;
    }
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
      get_channels_tv: { channels: [], groups: [] },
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
});
