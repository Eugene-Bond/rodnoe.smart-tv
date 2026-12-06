import { copyFile } from "node:fs/promises";

await Promise.all(
  ["appinfo.json", "index.html"].map((file) =>
    copyFile(
      new URL(`../apps/webos/${file}`, import.meta.url),
      new URL(`../dist/webos/${file}`, import.meta.url),
    ),
  ),
);
