import { describe, expect, it } from "vitest";
import {
  describeProgress,
  initialProgress,
  overallFraction,
  progressFraction,
  type ProgressEvent,
  reduceProgress,
} from "./progress";

const run = (events: ProgressEvent[]) => events.reduce(reduceProgress, initialProgress);

describe("progress", () => {
  it("is indeterminate while downloading", () => {
    const state = run([{ type: "phase", phase: "download" }]);
    expect(progressFraction(state)).toBeNull();
    expect(describeProgress(state)).toBe("Downloading…");
  });

  it("moves forward step by step in a pack", () => {
    const base: ProgressEvent[] = [
      { type: "packs", total: 2 },
      { type: "pack", index: 0, total: 2, name: "a" },
    ];
    const audio = progressFraction(run([...base, { type: "step", step: "audio", pack: 0 }]))!;
    const zip = progressFraction(run([...base, { type: "step", step: "zip", pack: 0 }]))!;
    expect(audio).toBeGreaterThan(0);
    expect(zip).toBeGreaterThan(audio);
    expect(zip).toBeLessThan(0.5);
  });

  it("the second pack starts at one half", () => {
    const state = run([
      { type: "packs", total: 2 },
      { type: "pack", index: 1, total: 2, name: "b" },
    ]);
    expect(progressFraction(state)).toBe(0.5);
    expect(describeProgress(state)).toBe("Pack 2/2 · Preparing");
  });

  it("collects the warnings", () => {
    const state = run([{ type: "warning", message: "TTS failed" }]);
    expect(state.warnings).toEqual(["TTS failed"]);
  });

  it("collects the zips and ends at 100%", () => {
    const state = run([
      { type: "packs", total: 1 },
      { type: "zip", path: "/out/a.zip" },
      { type: "done", seconds: 12.4 },
    ]);
    expect(state.zips).toEqual(["/out/a.zip"]);
    expect(progressFraction(state)).toBe(1);
    expect(describeProgress(state)).toBe("Done in 12 s");
  });

  it("overall progress : the mean of the runs, unknown if one is unknown", () => {
    const half = run([{ type: "packs", total: 2 }, { type: "pack", index: 1, total: 2, name: "b" }]);
    const done = run([{ type: "packs", total: 1 }, { type: "done", seconds: 1 }]);
    expect(overallFraction([half, done])).toBe(0.75);
    expect(overallFraction([half, initialProgress])).toBeNull();
    expect(overallFraction([])).toBeNull();
  });
});
