import { describe, expect, it, vi } from "vitest";
import {
  HOUR,
  ProviderError,
  formatTime,
  programProgress,
} from "../provider-core";
import { createRodnoeProvider } from "./index";
import { parseEnvelope, passwordDigest, SessionManager } from "./session";
import { API_BASE, postTransport, type Transport } from "./transport";

const credentials = { username: "test", password: "fixture" };
const ok = { message: "OK" };

describe("documented Client API", () => {
  it("uses the hexadecimal MD5 login transformation", () => {
    expect(passwordDigest({ username: "test", password: "test" })).toBe(
      "db2d303c20b9468bbe90114d3d1874b3",
    );
  });

  it("sends form parameters as an HTTPS POST and omits cookies", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(ok)));
    await postTransport(fetcher)("login", {
      login: "две строки&more",
      pass: "example",
    });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe(`${API_BASE}login`);
    expect(options).toMatchObject({
      method: "POST",
      credentials: "omit",
      redirect: "error",
    });
    expect(String(options?.body)).toBe(
      "login=%D0%B4%D0%B2%D0%B5+%D1%81%D1%82%D1%80%D0%BE%D0%BA%D0%B8%26more&pass=example",
    );
  });

  it("normalizes catalogue types and validates optional or malformed fields", async () => {
    const transport = vi.fn<Transport>(async (command) => {
      if (command === "login") return { sid: "fixture-session" };
      if (command === "get_account_info")
        return { account: { name: "Viewer" } };
      return {
        options: { count: "26" },
        groups: [
          {
            id: 8,
            type: "4",
            title: String.raw`L'histoire de \"l'autre\" (A\B)`,
            pic: "http://core.rodnoe.tv/img/movies/fixture.jpg",
          },
          { id: 7 },
          { title: "missing ID" },
        ],
      };
    });
    const provider = createRodnoeProvider(transport);
    await provider.login(credentials);
    const result = await provider.catalogue({
      parentId: "4",
      search: "кино",
      kind: "episode",
    });
    expect(result.items).toMatchObject([
      {
        id: "8",
        kind: "episode",
        title: `L'histoire de "l'autre" (A\\B)`,
        image: "https://core.rodnoe.tv/img/movies/fixture.jpg",
      },
    ]);
    expect(result.nextPage).toBe(2);
    expect(transport).toHaveBeenLastCalledWith(
      "get_list_movie",
      expect.objectContaining({
        parent: "4",
        type: "4",
        word: "кино",
        limit: "24",
      }),
      undefined,
    );
  });

  it("resolves provider channel logo templates to HTTPS", async () => {
    const logoBase = "http://xlink.ws/iptv/core/img/ico/tv/";
    let icons: Record<string, string> = {
      default: `${logoBase}%ICON%.gif`,
      playback: `${logoBase}playback/%ICON%.png`,
      middle: `${logoBase}middle/%ICON%.png`,
    };
    const transport: Transport = async (command) => {
      if (command === "login") return { sid: "fixture-session" };
      if (command === "get_account_info") return { account: {} };
      return {
        icons,
        channels: [
          { id: 1, name: "Fixture TV", icon: "fixture.tv" },
          { id: 2, name: "Direct logo", icon: `${logoBase}direct.png` },
          { id: 3, name: "Unknown host", icon: "http://example.test/tv.png" },
          { id: 4, name: "Missing logo" },
        ],
      };
    };
    const provider = createRodnoeProvider(transport);
    await provider.login(credentials);
    const channelImages = async () =>
      (await provider.channels()).channels.map((channel) => channel.image);
    const secureBase = logoBase.replace("http:", "https:");
    expect(await channelImages()).toEqual([
      `${secureBase}middle/fixture.tv.png`,
      `${secureBase}direct.png`,
      undefined,
      undefined,
    ]);

    icons = {
      middle: "http://xlink.ws.example.test/iptv/core/img/ico/tv/%ICON%.png",
      playback: "http://xlink.ws/unverified/%ICON%.png",
      small: `${logoBase}small/%ICON%.png?token=fixture`,
      legacy: `${logoBase}%s.gif`,
    };
    expect((await channelImages())[0]).toBe(`${secureBase}fixture.tv.gif`);
  });

  it("uses documented filter lookups and sends combined filters on every page", async () => {
    const responses: Record<string, unknown> = {
      login: { sid: "fixture-session" },
      get_account_info: { account: {} },
      get_type_movie: { groups: { item: { id: 4, title: "series" } } },
      get_country_movie: {
        groups: [
          { id: 2, title: "Австралия" },
          { id: 2, title: "duplicate" },
          {},
        ],
      },
      get_lang_movie: { groups: [{ id: "1", title: "ru" }] },
      get_quality_movie: { groups: [{ id: "2", title: "1080" }] },
      get_genre_movie: { groups: [{ id: "1", title: "Adventure" }] },
      get_audio_lang: { lang: [{ title: "eng" }] },
      get_quality_tv: { groups: [{ code: "hq", name: "high" }] },
      get_channels_tv: { icons: {}, groups: [] },
      get_list_movie: { options: { count: "0" } },
    };
    const transport = vi.fn<Transport>(async (command) => responses[command]);
    const provider = createRodnoeProvider(transport);
    await provider.login(credentials);
    expect(await provider.catalogueOptions("type")).toEqual([
      { id: "4", title: "series", contentKind: "episode" },
    ]);
    expect(await provider.catalogueOptions("country")).toEqual([
      { id: "2", title: "Австралия" },
    ]);
    expect(await provider.catalogueOptions("language")).toEqual([
      { id: "1", title: "ru" },
    ]);
    expect(await provider.catalogueOptions("quality")).toEqual([
      { id: "2", title: "1080" },
    ]);
    expect(await provider.catalogueOptions("genre")).toEqual([
      { id: "1", title: "Adventure" },
    ]);
    expect(await provider.channelOptions("language")).toEqual([
      { id: "eng", title: "eng" },
    ]);
    expect(await provider.channelOptions("quality")).toEqual([
      { id: "hq", title: "high" },
    ]);
    expect(
      await provider.channels(undefined, {
        languageId: "eng",
        qualityId: "hq",
      }),
    ).toEqual({
      groups: [],
      channels: [],
    });
    expect(transport).toHaveBeenLastCalledWith(
      "get_channels_tv",
      {
        sid: "fixture-session",
        with_groups: "1",
        with_epg: "1",
        afilter: "eng",
        quality: "hq",
      },
      undefined,
    );
    await provider.catalogue({
      typeId: "4",
      countryId: "2",
      languageId: "1",
      qualityId: "2",
      genreIds: ["1", "3"],
      yearFrom: 2000,
      yearTo: 2020,
      sort: "titleDescending",
      search: "Пример",
      ids: ["11", "27"],
      parentId: "9",
      page: 2,
    });
    expect(transport).toHaveBeenLastCalledWith(
      "get_list_movie",
      {
        sid: "fixture-session",
        extended: "1",
        limit: "24",
        page: "2",
        type: "4",
        country: "2",
        lang: "1",
        quality: "2",
        genre: "1,3",
        year: "2000,2020",
        sort: "name",
        word: "Пример",
        idlist: "11,27",
        parent: "9",
      },
      undefined,
    );

    await provider.catalogue({ yearFrom: 2020 });
    expect(transport.mock.lastCall?.[1].year).toBe(">2019");
    await provider.catalogue({ yearTo: 2020, sort: "oldest" });
    expect(transport.mock.lastCall?.[1]).toMatchObject({
      year: "<2021",
      order: "1",
    });
    expect(transport.mock.lastCall?.[1]).not.toHaveProperty("sort");
    await provider.catalogue({ yearFrom: 2020, yearTo: 2020, sort: "title" });
    expect(transport.mock.lastCall?.[1]).toMatchObject({
      year: "2020",
      sort: "name",
      order: "1",
    });
  });

  it("preserves canonical archive time and rejects insecure authorized media", async () => {
    const transport = vi.fn<Transport>(async (command) => {
      if (command === "login") return { sid: "session" };
      if (command === "get_account_info") return { account: {} };
      if (command === "get_epg")
        return {
          channels: [
            {
              id: 1,
              time_shift: 3600,
              epg: [
                {
                  begin: "1761442200",
                  end: "1761445800",
                  title: String.raw`Late \"broadcast\"`,
                  has_archive: 1,
                },
              ],
            },
          ],
        };
      return { url: "http://example.test/stream?token=redacted" };
    });
    const provider = createRodnoeProvider(transport);
    await provider.login(credentials);
    const start = 1761442200000;
    const [program] = await provider.guide({
      channelIds: ["1"],
      start,
      end: start + HOUR,
    });
    expect(program).toMatchObject({
      start,
      end: start + HOUR,
      title: 'Late "broadcast"',
      archive: true,
    });
    expect(programProgress(program!, start + HOUR / 2)).toBe(0.5);
    expect(() =>
      formatTime(program!.start, "en", "Europe/Berlin"),
    ).not.toThrow();
    await expect(
      provider.resolve({ kind: "archive", id: "1", start }),
    ).rejects.toMatchObject({ code: "insecureStream" });
    expect(transport).toHaveBeenLastCalledWith(
      "get_url_tv",
      { cid: "1", vformat: "hls", uts: "1761442200", sid: "session" },
      undefined,
    );
  });

  it("does not expose raw provider error strings or malformed responses", () => {
    expect(() => parseEnvelope([{ token: "sensitive" }])).toThrow(
      ProviderError,
    );
    expect(() =>
      parseEnvelope({
        error: { code: "WRONG_IP", message: "session ID is sensitive" },
      }),
    ).toThrow(/^restriction$/);
    expect(() =>
      parseEnvelope({
        error: { code: "URL_PROTECTED", message: "stored parental code" },
      }),
    ).toThrow(/^parental$/);
  });

  it("only exposes authorized HTTP VOD from the verified Fire TV media server", async () => {
    const vod = { kind: "vod", id: "8" } as const;
    const approvedUrl = "http://185.97.150.12:9274/video?token=fixture";
    let url = approvedUrl;
    const transport: Transport = async (command) => {
      if (command === "login") return { sid: "session" };
      if (command === "get_account_info") return { account: {} };
      return { url };
    };
    const standard = createRodnoeProvider(transport);
    const fireTv = createRodnoeProvider(transport, { allowLegacyVod: true });
    await Promise.all([standard.login(credentials), fireTv.login(credentials)]);
    await expect(standard.resolve(vod)).rejects.toMatchObject({
      code: "insecureStream",
    });
    await expect(fireTv.resolve(vod)).resolves.toMatchObject({
      url: approvedUrl,
    });
    await expect(
      fireTv.resolve({ kind: "live", id: "8" }),
    ).rejects.toMatchObject({ code: "insecureStream" });
    for (const alternate of [
      "http://185.97.150.12:1234/video?token=fixture",
      "http://example.test/video?token=fixture",
    ]) {
      url = alternate;
      await expect(fireTv.resolve(vod)).rejects.toMatchObject({
        code: "unapprovedVodServer",
      });
    }
    url = "https://example.test/video.mp4?token=fixture";
    await expect(fireTv.resolve(vod)).resolves.toMatchObject({
      url,
      format: "file",
    });
  });
});

describe("session management", () => {
  it("delegates saved sign-in and renewal to the native transport", async () => {
    let logins = 0;
    const transport = vi.fn<Transport>(async (command, fields) => {
      if (command === "login") return { sid: `session-${++logins}` };
      if (command === "get_account_info")
        return { account: { name: "Fixture" } };
      return fields.sid === "session-1" ? { error: { code: "STIMEOUT" } } : ok;
    });
    const provider = createRodnoeProvider(transport);
    await expect(
      provider.loginSaved(credentials.username),
    ).resolves.toMatchObject({
      displayName: "Fixture",
    });
    await expect(provider.validateSession()).resolves.toBeUndefined();
    expect(
      transport.mock.calls.filter(([command]) => command === "login"),
    ).toEqual([
      ["login", { login: credentials.username }, undefined],
      ["login", { login: credentials.username }, undefined],
    ]);
  });

  it("deduplicates parallel renewal and retries each read once", async () => {
    let logins = 0;
    const transport = vi.fn<Transport>(async (command, fields) => {
      if (command === "login") return { sid: `session-${++logins}` };
      return fields.sid === "session-1" ? { error: { code: "STIMEOUT" } } : ok;
    });
    const manager = new SessionManager(transport);
    await manager.start(credentials);
    await expect(
      Promise.all([manager.call("get_epg"), manager.call("get_channels_tv")]),
    ).resolves.toEqual([ok, ok]);
    expect(logins).toBe(2);
    expect(
      transport.mock.calls.filter(([name]) => name === "get_epg"),
    ).toHaveLength(2);
  });

  it("does not replay a failed mutation", async () => {
    const transport = vi.fn<Transport>(async (command) =>
      command === "login"
        ? { sid: "session" }
        : { error: { code: "STIMEOUT" } },
    );
    const manager = new SessionManager(transport);
    await manager.start(credentials);
    await expect(
      manager.call(
        "set",
        { var: "media_server_id", val: "1" },
        undefined,
        false,
      ),
    ).rejects.toMatchObject({ code: "expired" });
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("rejects a late login after logout instead of restoring the session", async () => {
    let response: (value: unknown) => void = () => undefined;
    const manager = new SessionManager(
      () =>
        new Promise((resolve) => {
          response = resolve;
        }),
    );
    const login = manager.start(credentials);
    await manager.logout();
    response({ sid: "late-session" });
    await expect(login).rejects.toMatchObject({ code: "cancelled" });
    await expect(manager.call("noop")).rejects.toMatchObject({
      code: "expired",
    });
  });
});
