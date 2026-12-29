/** Progress events of `--progress-json` (see utils/progress.ts of the CLI) */
export const PACK_STEPS = ["images", "items", "audio", "convert-images", "zip"] as const;
export type PackStep = typeof PACK_STEPS[number];

export type ProgressEvent =
  | { type: "phase"; phase: "download" | "import" }
  | { type: "packs"; total: number }
  | { type: "pack"; index: number; total: number; name: string }
  | { type: "step"; step: PackStep; pack: number }
  | { type: "item"; step: "items" | "audio" | "convert-images"; name: string }
  | { type: "zip"; path: string }
  | { type: "warning"; message: string }
  | { type: "done"; seconds: number };

export type ProgressState = {
  phase: "download" | "import" | null;
  packs: number;
  packIndex: number;
  packName: string;
  step: PackStep | null;
  item: string | null;
  zips: string[];
  warnings: string[];
  done: boolean;
  seconds: number | null;
};

export const initialProgress: ProgressState = {
  phase: null,
  packs: 0,
  packIndex: 0,
  packName: "",
  step: null,
  item: null,
  zips: [],
  warnings: [],
  done: false,
  seconds: null,
};

export function reduceProgress(state: ProgressState, event: ProgressEvent): ProgressState {
  switch (event.type) {
    case "phase":
      return { ...state, phase: event.phase };
    case "packs":
      return { ...state, packs: event.total };
    case "pack":
      return {
        ...state,
        packs: event.total,
        packIndex: event.index,
        packName: event.name,
        step: null,
        item: null,
      };
    case "step":
      return { ...state, packIndex: event.pack, step: event.step, item: null };
    case "item":
      return { ...state, item: event.name };
    case "zip":
      return { ...state, zips: [...state.zips, event.path] };
    case "warning":
      return { ...state, warnings: [...state.warnings, event.message] };
    case "done":
      return { ...state, done: true, seconds: event.seconds, step: null, item: null };
  }
}

// where each step starts in the progress of a pack, audio conversion is the longest
const STEP_START: Record<PackStep, number> = {
  images: 0,
  items: 0.05,
  audio: 0.3,
  "convert-images": 0.75,
  zip: 0.85,
};

/** 0..1, or null while the number of packs is not known (downloads) */
export function progressFraction(state: ProgressState): number | null {
  if (state.done) return 1;
  if (!state.packs) return null;
  const inPack = state.step ? STEP_START[state.step] : 0;
  return Math.min(1, (state.packIndex + inPack) / state.packs);
}

export const STEP_LABELS: Record<PackStep, string> = {
  images: "Extracting images",
  items: "Generating menu items",
  audio: "Converting audio",
  "convert-images": "Converting images",
  zip: "Creating the zip",
};

export function describeProgress(state: ProgressState): string {
  if (state.done) return `Done in ${Math.round(state.seconds ?? 0)} s`;
  if (!state.packs) {
    return state.phase === "download"
      ? "Downloading…"
      : state.phase === "import"
      ? "Reading the audio files…"
      : "Starting…";
  }
  const pack = state.packs > 1 ? `Pack ${state.packIndex + 1}/${state.packs} · ` : "";
  return pack + (state.step ? STEP_LABELS[state.step] : "Preparing");
}

/** The progress of several runs together : the mean of their fractions, null if one is not known */
export function overallFraction(states: ProgressState[]): number | null {
  if (!states.length) return null;
  const fractions = states.map(progressFraction);
  if (fractions.some((f) => f === null)) return null;
  return (fractions as number[]).reduce((sum, f) => sum + f, 0) / fractions.length;
}
