/**
 * Machine readable progress, for the apps that run the generator (--progress-json) :
 * one JSON event per line on stdout, prefixed by PROGRESS_PREFIX.
 */
export const PROGRESS_PREFIX = "@@spg-progress ";

export const PACK_STEPS = ["images", "items", "audio", "convert-images", "zip"] as const;

export type ProgressEvent =
  | { type: "phase"; phase: "download" | "import" }
  | { type: "packs"; total: number }
  | { type: "pack"; index: number; total: number; name: string }
  | { type: "step"; step: typeof PACK_STEPS[number]; pack: number }
  | { type: "item"; step: "items" | "audio" | "convert-images"; name: string }
  | { type: "zip"; path: string }
  | { type: "warning"; message: string }
  | { type: "done"; seconds: number };

let enabled = false;

export function enableProgress(value: boolean) {
  enabled = value;
}

export function emitProgress(event: ProgressEvent) {
  if (enabled) console.log(PROGRESS_PREFIX + JSON.stringify(event));
}

/** Something failed but the run goes on : shown by the apps, and in the log */
export function warn(message: string) {
  console.log(`\x1b[41m ! ${message} \x1b[0m`);
  emitProgress({ type: "warning", message });
}
