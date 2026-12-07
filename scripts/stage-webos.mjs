import { copyFile, readFile, writeFile } from "node:fs/promises";

const source = new URL("../apps/webos/", import.meta.url);
const target = new URL("../dist/webos/", import.meta.url);
const appInfo = JSON.parse(
  await readFile(new URL("appinfo.json", source), "utf8"),
);
if (process.env.RODNOE_RELEASE_VERSION)
  appInfo.version = process.env.RODNOE_RELEASE_VERSION;

await Promise.all([
  writeFile(
    new URL("appinfo.json", target),
    JSON.stringify(appInfo, null, 2) + "\n",
  ),
  copyFile(new URL("index.html", source), new URL("index.html", target)),
]);
