import assert from "node:assert/strict";
import { test } from "node:test";
import {
  autoBump,
  bumpVersion,
  nextVersion,
  parseCommit,
  prependChangelog,
  renderSection,
  VERSION_FILES,
} from "./release.mjs";

const commit = (subject, body = "") => parseCommit({ hash: "a".repeat(40), subject, body });

test("parseCommit : type, scope, breaking", () => {
  assert.deepEqual(
    { ...commit("feat(app): rename a config"), hash: "" },
    { hash: "", type: "feat", scope: "app", breaking: false, subject: "rename a config", breakingNote: undefined },
  );
  assert.equal(commit("fix!: x").breaking, true);
  assert.equal(commit("fix: x", "BREAKING CHANGE: configs moved").breakingNote, "configs moved");
  assert.equal(commit("Merge branch main"), undefined);
});

test("autoBump : breaking > feat > anything else", () => {
  assert.equal(autoBump([commit("fix: a"), commit("feat: b")]), "minor");
  assert.equal(autoBump([commit("fix: a"), commit("feat!: b")]), "major");
  assert.equal(autoBump([commit("fix: a"), commit("chore: b")]), "patch");
  assert.equal(autoBump([]), "patch");
});

test("bumpVersion", () => {
  assert.equal(bumpVersion("1.2.3", "patch"), "1.2.4");
  assert.equal(bumpVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(bumpVersion("1.2.3", "major"), "2.0.0");
  assert.throws(() => bumpVersion("1.2", "patch"));
});

test("nextVersion : the first release keeps the version of the files in auto", () => {
  const base = { current: "0.1.0", commits: [commit("feat: a")] };
  assert.equal(nextVersion({ ...base, bump: "auto", hasPreviousRelease: false }).version, "0.1.0");
  assert.equal(nextVersion({ ...base, bump: "auto", hasPreviousRelease: true }).version, "0.2.0");
  assert.equal(nextVersion({ ...base, bump: "major", hasPreviousRelease: false }).version, "1.0.0");
  assert.throws(() => nextVersion({ ...base, bump: "huge", hasPreviousRelease: true }));
});

test("renderSection : breaking changes, features and fixes, links", () => {
  const text = renderSection({
    version: "0.2.0",
    date: "2026-12-30",
    previousTag: "app-v0.1.0",
    repo: "me/spg",
    commits: [commit("feat(app): rename"), commit("fix(player): wheel"), commit("chore: noise"), commit("feat!: new configs", "BREAKING CHANGE: reimport")],
  });
  assert.match(text, /^## \[0\.2\.0\]\(https:\/\/github\.com\/me\/spg\/compare\/app-v0\.1\.0\.\.\.app-v0\.2\.0\) \(2026-12-30\)/);
  assert.match(text, /### ⚠ BREAKING CHANGES\n\n- reimport/);
  assert.match(text, /### Features\n\n- rename \(\[aaaaaaa\]\(https:\/\/github\.com\/me\/spg\/commit\/a{40}\)\)\n- new configs/);
  assert.match(text, /### Bug Fixes\n\n- \*\*player:\*\* wheel/);
  assert.doesNotMatch(text, /noise/);
});

test("renderSection : a release without feat / fix", () => {
  assert.match(renderSection({ version: "0.1.1", date: "d", commits: [commit("chore: x")] }), /Maintenance release\./);
});

test("prependChangelog : new section first, one title", () => {
  const first = prependChangelog("", "## 0.1.0 (d)\n\n- a\n");
  assert.equal(first, "# Changelog\n\n## 0.1.0 (d)\n\n- a\n");
  const second = prependChangelog(first, "## 0.2.0 (d)\n\n- b\n");
  assert.equal(second, "# Changelog\n\n## 0.2.0 (d)\n\n- b\n\n## 0.1.0 (d)\n\n- a\n");
});

test("VERSION_FILES : the version of the app only", () => {
  const update = Object.fromEntries(VERSION_FILES);
  assert.equal(update["package.json"]('{\n  "version": "0.1.0",\n  "x": 1\n}', "1.0.0"), '{\n  "version": "1.0.0",\n  "x": 1\n}');
  assert.equal(update["src-tauri/tauri.conf.json"]('{ "productName": "A", "version": "0.1.0" }', "0.2.0"), '{ "productName": "A", "version": "0.2.0" }');
  assert.equal(update["src-tauri/Cargo.toml"]('[package]\nname = "x"\nversion = "0.1.0"\n\n[dependencies]\ntauri = { version = "2" }\n', "0.3.0"), '[package]\nname = "x"\nversion = "0.3.0"\n\n[dependencies]\ntauri = { version = "2" }\n');
  const lock = '[[package]]\nname = "serde"\nversion = "1.0.0"\n\n[[package]]\nname = "studio-pack-generator-app"\nversion = "0.1.0"\n';
  assert.equal(update["src-tauri/Cargo.lock"](lock, "0.4.0"), lock.replace('version = "0.1.0"', 'version = "0.4.0"'));
  const npmLock = JSON.parse(update["package-lock.json"](JSON.stringify({ version: "0.1.0", packages: { "": { version: "0.1.0" }, a: { version: "5.0.0" } } }), "0.5.0"));
  assert.deepEqual([npmLock.version, npmLock.packages[""].version, npmLock.packages.a.version], ["0.5.0", "0.5.0", "5.0.0"]);
});
