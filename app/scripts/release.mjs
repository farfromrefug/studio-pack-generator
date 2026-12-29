#!/usr/bin/env node
// Release helper of the desktop app (used by .github/workflows/release-app.yml, runs locally too).
//
//   node scripts/release.mjs <auto|patch|minor|major> [--dry-run] [--notes <file>] [--repo <owner/name>]
//
// - finds the last release tag (app-vX.Y.Z) and the commits since then that touch app/
// - computes the next version : auto reads the conventional commits (breaking → major, feat → minor,
//   anything else → patch), the other values bump the given part
// - writes the version in package.json, package-lock.json, src-tauri/tauri.conf.json,
//   src-tauri/Cargo.toml and src-tauri/Cargo.lock, and prepends the section to CHANGELOG.md
// - prints "version=<x.y.z>" and "tag=app-v<x.y.z>" (GITHUB_OUTPUT format), the release notes go in --notes
//   (the section of the changelog without its heading)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TAG_PREFIX = "app-v";
export const BUMPS = ["auto", "patch", "minor", "major"];

const SECTIONS = [
  ["feat", "Features"],
  ["fix", "Bug Fixes"],
  ["perf", "Performance"],
];

/** "feat(app)!: message" → { type, scope, breaking, subject } ; undefined if it is not a conventional commit */
export function parseCommit({ hash = "", subject, body = "" }) {
  const match = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/.exec(subject.trim());
  if (!match) return undefined;
  const [, type, scope, bang, text] = match;
  const note = /^BREAKING[ -]CHANGE:\s*(.+)$/m.exec(body)?.[1];
  return {
    hash,
    type: type.toLowerCase(),
    scope: scope ?? "",
    breaking: Boolean(bang || note),
    subject: text.trim(),
    breakingNote: note?.trim(),
  };
}

export function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`Not a semantic version : ${version}`);
  return match.slice(1).map(Number);
}

/** The bump the commits ask for : major for a breaking change, minor for a feature, patch otherwise */
export function autoBump(commits) {
  if (commits.some((c) => c.breaking)) return "major";
  if (commits.some((c) => c.type === "feat")) return "minor";
  return "patch";
}

export function bumpVersion(version, bump) {
  const [major, minor, patch] = parseVersion(version);
  switch (bump) {
    case "major":
      return `${major + 1}.0.0`;
    case "minor":
      return `${major}.${minor + 1}.0`;
    case "patch":
      return `${major}.${minor}.${patch + 1}`;
    default:
      throw new Error(`Unknown bump : ${bump}`);
  }
}

/**
 * The next version. Without a previous release, the version of the files is the first one
 * (for "auto") : there is nothing to bump yet.
 */
export function nextVersion({ current, bump, commits, hasPreviousRelease }) {
  if (!BUMPS.includes(bump)) throw new Error(`Invalid bump "${bump}", expected one of ${BUMPS.join(", ")}`);
  if (bump === "auto") {
    if (!hasPreviousRelease) return { version: current, bump: "first release" };
    const kind = autoBump(commits);
    return { version: bumpVersion(current, kind), bump: kind };
  }
  return { version: bumpVersion(current, bump), bump };
}

/** The markdown section of a release : breaking changes first, then features, fixes... */
export function renderSection({ version, date, commits, previousTag, repo }) {
  const link = (hash) => (repo && hash ? ` ([${hash.slice(0, 7)}](https://github.com/${repo}/commit/${hash}))` : "");
  const line = (c) => `- ${c.scope && c.scope !== "app" ? `**${c.scope}:** ` : ""}${c.subject}${link(c.hash)}`;
  const heading = repo && previousTag
    ? `## [${version}](https://github.com/${repo}/compare/${previousTag}...${TAG_PREFIX}${version}) (${date})`
    : `## ${version} (${date})`;
  const parts = [heading];
  const breaking = commits.filter((c) => c.breaking);
  if (breaking.length) {
    parts.push("### ⚠ BREAKING CHANGES", breaking.map((c) => `- ${c.breakingNote ?? c.subject}${link(c.hash)}`).join("\n"));
  }
  for (const [type, title] of SECTIONS) {
    const items = commits.filter((c) => c.type === type);
    if (items.length) parts.push(`### ${title}`, items.map(line).join("\n"));
  }
  if (parts.length === 1) parts.push("Maintenance release.");
  return parts.join("\n\n") + "\n";
}

export function prependChangelog(existing, section) {
  const title = "# Changelog\n\n";
  const body = existing?.startsWith("# Changelog") ? existing.replace(/^# Changelog\s*/, "") : existing ?? "";
  return title + section + (body.trim() ? "\n" + body.trimStart() : "");
}

/** Every place of the app that says its version, as [path, (text, version) => text] */
export const VERSION_FILES = [
  ["package.json", (text, v) => text.replace(/("version":\s*")[^"]+/, `$1${v}`)],
  [
    "package-lock.json",
    (text, v) => {
      const lock = JSON.parse(text);
      lock.version = v;
      if (lock.packages?.[""]) lock.packages[""].version = v;
      return JSON.stringify(lock, null, 2) + "\n";
    },
  ],
  ["src-tauri/tauri.conf.json", (text, v) => text.replace(/("version":\s*")[^"]+/, `$1${v}`)],
  ["src-tauri/Cargo.toml", (text, v) => text.replace(/^(version\s*=\s*")[^"]+/m, `$1${v}`)],
  [
    "src-tauri/Cargo.lock",
    (text, v) => text.replace(/(name = "studio-pack-generator-app"\r?\nversion = ")[^"]+/, `$1${v}`),
  ],
];

export function currentVersion(appDir) {
  return JSON.parse(readFileSync(join(appDir, "package.json"), "utf8")).version;
}

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

/** The last release tag (the highest version) and the version it stands for */
export function lastReleaseTag(cwd) {
  const tags = git(["tag", "--list", `${TAG_PREFIX}*`], cwd).split("\n").filter(Boolean)
    .filter((t) => /^app-v\d+\.\d+\.\d+$/.test(t));
  tags.sort((a, b) => {
    const [x, y] = [a, b].map((t) => parseVersion(t.slice(TAG_PREFIX.length)));
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  return tags.at(-1);
}

export function readCommits(cwd, since, appPath) {
  const range = since ? [`${since}..HEAD`] : ["HEAD"];
  const out = git(["log", ...range, "--format=%H%x1f%s%x1f%b%x1e", "--", appPath], cwd);
  return out.split("\x1e").map((r) => r.trim()).filter(Boolean).flatMap((record) => {
    const [hash, subject, body] = record.split("\x1f");
    // the release commits of this script are not part of the changelog
    if (/^chore\(release\)/.test(subject)) return [];
    const commit = parseCommit({ hash, subject, body });
    return commit ? [commit] : [];
  });
}

function parseArgs(argv) {
  const args = { bump: undefined, dryRun: false, notes: undefined, repo: process.env.GITHUB_REPOSITORY };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--notes") args.notes = argv[++i];
    else if (a === "--repo") args.repo = argv[++i];
    else if (!args.bump) args.bump = a;
    else throw new Error(`Unexpected argument ${a}`);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const root = git(["rev-parse", "--show-toplevel"], appDir).trim();
  const appPath = appDir.slice(root.length + 1) || ".";

  const previousTag = lastReleaseTag(root);
  const commits = readCommits(root, previousTag, appPath);
  const current = currentVersion(appDir);
  if (previousTag && !commits.length && (args.bump ?? "auto") === "auto") {
    throw new Error(`Nothing to release : no commit touching ${appPath}/ since ${previousTag}`);
  }
  const { version, bump } = nextVersion({
    current: previousTag ? previousTag.slice(TAG_PREFIX.length) : current,
    bump: args.bump ?? "auto",
    commits,
    hasPreviousRelease: Boolean(previousTag),
  });
  const section = renderSection({
    version,
    date: new Date().toISOString().slice(0, 10),
    commits,
    previousTag,
    repo: args.repo,
  });

  console.error(`${previousTag ?? "no release yet"} → ${TAG_PREFIX}${version} (${bump}, ${commits.length} commit(s))`);
  console.error(section);
  if (!args.dryRun) {
    for (const [file, update] of VERSION_FILES) {
      const path = join(appDir, file);
      if (!existsSync(path)) continue;
      writeFileSync(path, update(readFileSync(path, "utf8"), version));
    }
    const changelog = join(appDir, "CHANGELOG.md");
    writeFileSync(changelog, prependChangelog(existsSync(changelog) ? readFileSync(changelog, "utf8") : "", section));
  }
  // also written by a dry run : it is only a file for the release, not part of the repository
  if (args.notes) writeFileSync(args.notes, section.replace(/^## .*\n\n?/, ""));
  console.log(`version=${version}`);
  console.log(`tag=${TAG_PREFIX}${version}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
