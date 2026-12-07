import { expect, test } from "@playwright/test";

type Saved = { username: string; password: string; pin?: string };
type Message = {
  id: number;
  method: string;
  fields: Record<string, unknown> & { fields?: Record<string, unknown> };
};
type Reply = { id: number; result?: unknown; error?: string };

test("Android restores sign-in and the validated parental PIN until sign-out", async ({
  page,
}) => {
  const credentials = {
    username: "fixture-account",
    password: "fixture-password",
  };
  let saved: Saved | null = null;
  let correctPin = "2468";
  let transientFailure = false;
  const protectedRequests: unknown[] = [];
  let plays = 0;
  await page.exposeFunction("mockNativeRequest", (message: Message): Reply => {
    const { id, method, fields } = message;
    const reply = (result: unknown) => ({ id, result });
    switch (method) {
      case "readSavedAccess":
        return reply(saved);
      case "saveAccount":
        expect(fields).toEqual(credentials);
        saved = { ...credentials, pin: saved?.pin };
        return reply({ pin: saved.pin });
      case "savePin":
        expect(fields.username).toBe(credentials.username);
        expect(saved).toBeTruthy();
        if (saved) saved.pin = (fields.pin as string | null) ?? undefined;
        return reply(true);
      case "clearSavedAccess":
        saved = null;
        return reply(true);
      case "play":
        plays += 1;
        return reply(true);
      case "provider":
        switch (fields.command) {
          case "login":
            expect(fields.fields).toEqual({
              login: credentials.username,
              pass: expect.stringMatching(/^[a-f\d]{32}$/),
            });
            if (transientFailure) return { id, error: "network" };
            return reply({ sid: "fixture-session" });
          case "get_account_info":
            return reply({ account: { name: "Test subscription" } });
          case "get_list_movie":
            return reply({
              count: 1,
              groups: [{ id: "movie-1", title: "Protected movie", type: "1" }],
            });
          case "get_channels_tv":
            return reply({ channels: [], groups: [] });
          case "get_url_movie": {
            const pin = fields.fields?.protect_code;
            protectedRequests.push(pin);
            return reply(
              pin === correctPin
                ? { url: "https://media.example.test/movie.mp4" }
                : { error: { code: "URL_PROTECTED" } },
            );
          }
        }
    }
    return reply(true);
  });
  await page.addInitScript(() => {
    const browser = window as unknown as {
      mockNativeRequest(message: Message): Promise<Reply>;
      RodnoeNative: {
        onmessage: ((message: { data: string }) => void) | null;
        postMessage(message: string): void;
      };
    };
    browser.RodnoeNative = {
      onmessage: null,
      postMessage(message) {
        void browser.mockNativeRequest(JSON.parse(message)).then((result) => {
          this.onmessage?.({ data: JSON.stringify(result) });
        });
      },
    };
  });
  await page.goto("http://127.0.0.1:4174");
  await page.getByLabel("Username").fill(credentials.username);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  const watch = page.getByRole("button", { name: "Watch now" });
  const input = page.getByLabel("Parental PIN");
  const unlock = async (pin: string) => {
    await input.fill(pin);
    await page.getByRole("button", { name: "Unlock" }).click();
  };
  await watch.click();
  await unlock("6543");
  await expect(page.getByRole("alert")).toHaveText(
    "Enter the correct parental PIN.",
  );
  expect(saved).toMatchObject(credentials);
  expect(saved).not.toHaveProperty("pin", "6543");
  await unlock(correctPin);
  await expect.poll(() => plays).toBe(1);
  expect(saved).toEqual({ ...credentials, pin: correctPin });

  transientFailure = true;
  await page.reload();
  const retry = page.getByRole("button", { name: "Retry saved sign-in" });
  await expect(retry).toBeFocused();
  transientFailure = false;
  await retry.click();
  await watch.click();
  await expect.poll(() => plays).toBe(2);
  expect(protectedRequests.slice(-2)).toEqual([undefined, correctPin]);
  await expect(input).toHaveCount(0);

  correctPin = "1357";
  await page.reload();
  await watch.click();
  await expect(input).toBeFocused();
  await expect.poll(() => saved).toEqual({ ...credentials, pin: undefined });
  await unlock(correctPin);
  await expect.poll(() => plays).toBe(3);
  expect(saved).toEqual({ ...credentials, pin: correctPin });
  const browserStorage = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage]),
  );
  expect(browserStorage).not.toContain(credentials.username);
  expect(browserStorage).not.toContain(credentials.password);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Username")).toBeFocused();
  expect(saved).toBeNull();
  await page.reload();
  await expect(page.getByLabel("Username")).toHaveValue("");
});
