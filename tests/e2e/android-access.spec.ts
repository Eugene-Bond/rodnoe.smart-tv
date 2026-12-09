import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

type Saved = {
  username: string;
  loginDigest: string;
  pin?: string;
  pinExpiresAt?: number;
};
type Message = {
  id: number;
  method: string;
  fields: Record<string, unknown> & { fields?: Record<string, unknown> };
};
type Reply = { id: number; result?: unknown; error?: string };

test("Android remembers a validated PIN only after a timed unlock", async ({
  page,
}) => {
  const duration = 3 * 60 * 60 * 1000;
  await page.clock.install();
  const credentials = {
    username: "fixture-account",
    password: "fixture-password",
  };
  const md5 = (value: string) => createHash("md5").update(value).digest("hex");
  const savedAccount = {
    username: credentials.username,
    loginDigest: md5(md5(credentials.username) + md5(credentials.password)),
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
        return reply(
          saved && {
            username: saved.username,
            pin: saved.pin,
            pinExpiresAt: saved.pinExpiresAt,
          },
        );
      case "saveAccount":
        expect(fields).toEqual(savedAccount);
        saved = { ...savedAccount };
        return reply({});
      case "savePin":
        expect(fields.username).toBe(credentials.username);
        expect(saved).toBeTruthy();
        saved =
          fields.pin === null
            ? { ...savedAccount }
            : {
                ...savedAccount,
                pin: fields.pin as string,
                pinExpiresAt: fields.pinExpiresAt as number,
              };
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
            if (saved) {
              expect(fields.fields).toEqual({ login: saved.username });
              expect(saved.loginDigest).toBe(savedAccount.loginDigest);
            } else {
              expect(fields.fields).toEqual({
                login: credentials.username,
                pass: savedAccount.loginDigest,
              });
            }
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
  const timed = page.getByRole("button", { name: "Unlock for 3 hours" });
  const once = page.getByRole("button", { name: "Unlock once" });
  const unlocked = page
    .getByRole("status")
    .filter({ hasText: /^PIN unlocked$/ });
  const settings = page.getByRole("button", { name: "Settings" });
  const unlockTimed = async (pin: string) => {
    await input.fill(pin);
    await timed.click();
  };
  await watch.click();
  await unlockTimed("6543");
  await expect(page.getByRole("alert")).toHaveText(
    "Enter the correct parental PIN.",
  );
  expect(saved).toEqual(savedAccount);

  await input.fill(correctPin);
  await input.press("ArrowDown");
  await expect(once).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => plays).toBe(1);
  expect(saved).toEqual(savedAccount);
  await expect(unlocked).toHaveCount(0);

  await page.keyboard.press("Escape");
  await watch.click();
  await expect(input).toBeFocused();
  const before = await page.evaluate(() => Date.now());
  await input.fill(correctPin);
  await input.press("ArrowDown");
  await expect(once).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(timed).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => plays).toBe(2);
  await expect(unlocked).toBeVisible();
  const after = await page.evaluate(() => Date.now());
  expect(saved).toMatchObject({ ...savedAccount, pin: correctPin });
  const expiry = (saved as Saved | null)?.pinExpiresAt ?? 0;
  expect(expiry).toBeGreaterThanOrEqual(before + duration);
  expect(expiry).toBeLessThanOrEqual(after + duration);

  transientFailure = true;
  await page.reload();
  const retry = page.getByRole("button", { name: "Retry saved sign-in" });
  await expect(retry).toBeFocused();
  transientFailure = false;
  await retry.click();
  await expect(unlocked).toBeVisible();
  await watch.click();
  await expect.poll(() => plays).toBe(3);
  expect(protectedRequests.slice(-2)).toEqual([undefined, correctPin]);
  await expect(input).toHaveCount(0);
  expect(saved).toMatchObject({ pinExpiresAt: expiry });

  await page.clock.fastForward(duration);
  await expect(unlocked).toHaveCount(0);
  await expect.poll(() => saved).toEqual(savedAccount);
  expect(plays).toBe(3);
  await page.keyboard.press("Escape");
  await watch.click();
  await expect(input).toBeFocused();
  await unlockTimed(correctPin);
  await expect.poll(() => plays).toBe(4);
  await page.keyboard.press("Escape");
  await settings.click();
  const forget = page.getByRole("button", { name: "Forget PIN" });
  await forget.focus();
  await page.keyboard.press("Enter");
  await expect(forget).toBeFocused();
  await expect(page.getByText("PIN locked", { exact: true })).toBeVisible();
  await expect(unlocked).toHaveCount(0);
  await expect.poll(() => saved).toEqual(savedAccount);

  // An upgraded app may encounter a record that predates timed unlocks.
  saved = { ...savedAccount, pin: correctPin };
  await page.reload();
  await watch.click();
  await expect(input).toBeFocused();
  expect(protectedRequests.slice(-1)).toEqual([undefined]);
  await unlockTimed(correctPin);
  await expect.poll(() => plays).toBe(5);

  correctPin = "1357";
  await page.reload();
  await watch.click();
  await expect(input).toBeFocused();
  await expect.poll(() => saved).toEqual(savedAccount);
  await unlockTimed(correctPin);
  await expect.poll(() => plays).toBe(6);
  expect(saved).toMatchObject({ ...savedAccount, pin: correctPin });
  const browserStorage = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage]),
  );
  expect(browserStorage).not.toContain(credentials.username);
  expect(browserStorage).not.toContain(credentials.password);
  expect(browserStorage).not.toContain(savedAccount.loginDigest);
  expect(browserStorage).not.toContain(correctPin);

  await page.keyboard.press("Escape");
  await settings.click();
  const offer = page.getByRole("button", { name: "Offer 3-hour unlock" });
  await expect(offer).toHaveAttribute("aria-pressed", "true");
  await offer.click();
  await expect(offer).toHaveAttribute("aria-pressed", "false");
  await expect(unlocked).toHaveCount(0);
  await expect.poll(() => saved).toEqual(savedAccount);
  await page.reload();
  await watch.click();
  await expect(input).toBeFocused();
  await expect(timed).toHaveCount(0);
  await expect(once).toBeVisible();
  await page.keyboard.press("Escape");
  await settings.click();
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Username")).toBeFocused();
  expect(saved).toBeNull();
  await page.reload();
  await expect(page.getByLabel("Username")).toHaveValue("");
});
