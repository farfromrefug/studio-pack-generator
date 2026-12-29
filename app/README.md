# Studio Pack Generator app

Desktop app (Tauri 2 + Svelte 5) in front of the generator command line.

| Page      | What it does                                                                                                                             |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Configs   | List, create, import, duplicate, delete the JSON configs of the CLI. Form for the main options, JSON tab for all of them. Runs a config with a progress bar and the log. |
| Templates | Creates a config from a YouTube playlist URL, a podcast RSS URL (+ optional website, Radio France gives extended data) or a folder of audio files (ID3 tags). |
| Packs     | Lists the zip packs of an output folder (title, flags, size, thumbnail), plays them like the device (wheel, OK, home), shows or deletes them. |
| Cache     | Sizes of the TTS cache, the `*-packs` work folders, the `youtube-*` downloads and the pack folders, delete them or reset their conversion markers. |
| Settings  | Generator command, folders, and a check of ffmpeg, ImageMagick, pico2wave, yt-dlp.                                                       |

## How it works

- A config is a file of the configs folder (`<app data>/configs`, see Settings), the same JSON as
  `studio-pack-generator --config <file>`.
- "Create pack" runs `<generator command> --config <file> --progress-json`. With `--progress-json`
  the CLI prints `@@spg-progress {json}` lines (phases, packs, steps, zip paths, see
  [utils/progress.ts](../utils/progress.ts)), the app turns them into the progress bar, the other
  lines go to the log.
- The generator command is `deno run -A --no-check <repo>/studio_pack_generator.ts` in a dev build and
  `studio-pack-generator` in a release build (compile it with `deno task gen-bin`). It can be changed
  in Settings, or with the `SPG_CLI` environment variable.
- The PATH of the app has `/opt/homebrew/bin`, `/usr/local/bin`, `~/.deno/bin`, `~/.cargo/bin` and
  `~/.local/bin` added : apps started from the Finder don't get the PATH of the shell.
- The packs are read in the zip files by the backend (`story.json`, `thumbnail.png`, `assets/*`), the
  preview is the navigation of the `stageNodes` / `actionNodes` ([src/lib/player.ts](src/lib/player.ts)).

## Develop

Needs Node.js, Rust and [the Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), plus
deno and ffmpeg for the generator.

```sh
cd app
npm install
npm run tauri dev      # the app, with hot reload
npm run tauri build    # the installers
npm test               # vitest : player, progress, templates
npm run check          # svelte-check
cd src-tauri && cargo test
```

## Release

The workflow [Release app](../.github/workflows/release-app.yml) (Actions → Release app → Run workflow, on `main`) :

1. computes the next version from the last `app-v*` tag and the commits that touch `app/` : `bump`
   is `auto` (breaking change → major, `feat` → minor, anything else → patch), `patch`, `minor` or
   `major`. Without a previous release, `auto` releases the version of the files (first release).
2. writes it in `package.json`, `package-lock.json`, `tauri.conf.json`, `Cargo.toml` and
   `Cargo.lock`, adds the section to [CHANGELOG.md](CHANGELOG.md), commits `chore(release): app vX.Y.Z`
   on `main` and pushes the tag `app-vX.Y.Z`.
3. builds the installers (macOS Apple silicon and Intel, Linux, Windows) in a draft GitHub release,
   then publishes it. The release of the CLI (`v*` tags) stays the latest one of the repository.

`runner` builds the macOS installers on the self-hosted runner (label `self-hosted-mbpro`) instead of
the GitHub ones : it needs node 22+, rustup and Xcode installed, and the runner registered for the repository.
`dry_run` only prints the next version and the changelog in the summary of the run. Locally :
`npm run release:dry-run` (and `npm run test:release` for the tests of the script).
The commits must follow the [conventional commits](https://www.conventionalcommits.org) :
`feat(app): …`, `fix(app): …`, `feat(app)!: …` for a breaking change.
The installers are not signed (macOS : right click → Open the first time).
