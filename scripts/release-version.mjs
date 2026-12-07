const tag = process.argv[2] ?? "";
const version = /^v?(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(
  tag,
);

if (!version || Number(version[1]) > 2099) {
  process.stderr.write(
    "Use a release tag such as v1.2.3 or 1.2.3, with major 0–2099 and minor and patch 0–999.\n",
  );
  process.exit(1);
}

const [, major, minor, patch] = version;
// Android requires an increasing positive versionCode, capped at 2,100,000,000.
const versionCode =
  Number(major) * 1_000_000 + Number(minor) * 1_000 + Number(patch) + 1;
process.stdout.write(
  `version=${major}.${minor}.${patch}\nversion_code=${versionCode}\n`,
);
