import { join } from "@std/path";
import { exists } from "@std/fs";
import { renameManifestEntries } from "../utils/redo.ts";

/** A chapter of the pack as it must be in the folder */
export type ChapterSlot = {
  /** file name without extension, "<number> <title>" */
  base: string;
  title: string;
  /** identifies the chapter, whatever its position */
  key: string;
};

/** A chapter of a previous run, as written in its "<base>-metadata.json" */
export type ExistingChapter = { base: string; title?: string; key: string };

export type Move = {
  from: string;
  to: string;
  /** false when the generated titles (image, audio) don't say the same thing at the new position */
  keepGenerated: boolean;
};

/**
 * The chapters of a previous run that are now at another position : their files are renamed to the
 * new position instead of being copied, converted and generated again.
 * An ambiguous chapter (the same key twice) is left alone.
 */
export function planMoves(existing: ExistingChapter[], wanted: ChapterSlot[]): Move[] {
  const count = (items: { key: string }[], key: string) => items.filter((i) => i.key === key).length;
  const moves: Move[] = [];
  for (const slot of wanted) {
    if (count(wanted, slot.key) !== 1 || count(existing, slot.key) !== 1) continue;
    const old = existing.find((e) => e.key === slot.key)!;
    if (old.base === slot.base) continue;
    moves.push({ from: old.base, to: slot.base, keepGenerated: old.title === slot.title });
  }
  return moves;
}

const GENERATED = /^-generated\.item\./;

/** The files that belong to the chapter `base` : "<base>.mp3", "<base>-metadata.json"... */
function familyRest(name: string, base: string): string | undefined {
  if (!name.startsWith(base)) return undefined;
  const rest = name.slice(base.length);
  return /^(\..+|-metadata\.json|-generated\.item\..+)$/.test(rest) ? rest : undefined;
}

/** Read the chapters written by a previous run in `dir` */
export async function readExistingChapters(dir: string): Promise<ExistingChapter[]> {
  const chapters: ExistingChapter[] = [];
  for await (const entry of Deno.readDir(dir)) {
    if (!entry.isFile || !entry.name.endsWith("-metadata.json")) continue;
    try {
      const metadata = JSON.parse(await Deno.readTextFile(join(dir, entry.name)));
      chapters.push({
        base: entry.name.slice(0, -"-metadata.json".length),
        title: metadata?.title,
        key: JSON.stringify(metadata?.tags ?? null),
      });
    } catch { /* not a chapter metadata */ }
  }
  return chapters;
}

/** Rename the files of the moved chapters, all the moves at once (a chapter can take the place of another) */
export async function applyMoves(dir: string, moves: Move[]) {
  if (!moves.length) return;
  const names: string[] = [];
  for await (const entry of Deno.readDir(dir)) if (entry.isFile) names.push(entry.name);

  const stamp = `.spg-move-${Date.now()}-`;
  const staged: { temp: string; target: string }[] = [];
  // 1. out of the way, under a temporary name
  for (const [i, move] of moves.entries()) {
    for (const name of names) {
      const rest = familyRest(name, move.from);
      if (rest === undefined) continue;
      if (!move.keepGenerated && GENERATED.test(rest)) {
        await Deno.remove(join(dir, name));
        continue;
      }
      const temp = `${stamp}${i}${rest}`;
      await Deno.rename(join(dir, name), join(dir, temp));
      staged.push({ temp, target: move.to + rest });
    }
  }
  // 2. whatever is left at the target position belongs to a chapter that is gone
  for (const move of moves) {
    for (const name of names) {
      const rest = familyRest(name, move.to);
      if (rest !== undefined && await exists(join(dir, name))) {
        await Deno.remove(join(dir, name));
      }
    }
  }
  // 3. at the new position
  for (const { temp, target } of staged) {
    await Deno.rename(join(dir, temp), join(dir, target));
  }

  const byFrom = new Map(moves.map((m) => [m.from, m]));
  const byTo = new Map(moves.map((m) => [m.to, m]));
  await renameManifestEntries(dir, (entry) => {
    const base = entry.replace(GENERATED_ENTRY, "");
    const suffix = entry.slice(base.length);
    const move = byFrom.get(base);
    if (move) return move.keepGenerated ? move.to + suffix : undefined;
    // a generated file removed from the target position
    return byTo.has(base) ? undefined : entry;
  });
}

const GENERATED_ENTRY = /-generated\.item$/;
