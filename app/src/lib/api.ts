import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { ProgressEvent } from "./progress";
import type {
  CacheEntry,
  ConfigInfo,
  EffectiveSettings,
  MadePack,
  PackInfo,
  Settings,
  ToolInfo,
} from "./types";

export const api = {
  getSettings: () => invoke<EffectiveSettings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<EffectiveSettings>("save_settings", { settings }),
  checkTools: () => invoke<ToolInfo[]>("check_tools"),

  listConfigs: () => invoke<ConfigInfo[]>("list_configs"),
  readConfig: (name: string) => invoke<string>("read_config", { name }),
  writeConfig: (name: string, content: string) => invoke<string>("write_config", { name, content }),
  deleteConfig: (name: string) => invoke<void>("delete_config", { name }),
  recordPacks: (config: string, zips: string[]) => invoke<void>("record_packs", { config, zips }),
  movePackIndex: (from: string, to: string) => invoke<void>("move_pack_index", { from, to }),
  madePacks: () => invoke<Record<string, MadePack[]>>("made_packs"),
  importConfig: (path: string) => invoke<string>("import_config", { path }),
  writeScript: (name: string, content: string) => invoke<string>("write_script", { name, content }),

  runGenerator: (config: string, runId: string, redo: string[] = []) =>
    invoke<void>("run_generator", { config, runId, redo }),
  cancelRun: (runId: string) => invoke<void>("cancel_run", { runId }),

  listPacks: (folder: string) => invoke<PackInfo[]>("list_packs", { folder }),
  packStory: (path: string) => invoke<string>("pack_story", { path }),
  packFile: (path: string, name: string) => invoke<ArrayBuffer>("pack_file", { path, name }),

  scanCache: (folder: string) => invoke<CacheEntry[]>("scan_cache", { folder }),
  deletePath: (path: string, roots: string[]) => invoke<void>("delete_path", { path, roots }),
  clearMarkers: (path: string, roots: string[]) => invoke<number>("clear_markers", { path, roots }),
  ensureDir: (path: string) => invoke<void>("ensure_dir", { path }),
};

export async function pickFolder(title: string, defaultPath?: string): Promise<string | null> {
  const result = await open({ directory: true, multiple: false, title, defaultPath });
  return typeof result === "string" ? result : null;
}

export async function pickFile(
  title: string,
  extensions?: string[],
): Promise<string | null> {
  const result = await open({
    directory: false,
    multiple: false,
    title,
    filters: extensions ? [{ name: extensions.join(", "), extensions }] : undefined,
  });
  return typeof result === "string" ? result : null;
}

/** The file manager on the folder of the file, the file selected */
export function reveal(path: string) {
  return invoke<void>("reveal_in_folder", { path }).catch((e) => {
    alert(String(e));
  });
}

export type LogEvent = { runId: string; stream: "stdout" | "stderr"; line: string };
export type ProgressMessage = { runId: string; event: ProgressEvent };
export type ExitEvent = { runId: string; code: number | null; error: string | null };

export function onGeneratorEvents(handlers: {
  log: (e: LogEvent) => void;
  progress: (e: ProgressMessage) => void;
  exit: (e: ExitEvent) => void;
}): Promise<UnlistenFn[]> {
  return Promise.all([
    listen<LogEvent>("spg-log", (e) => handlers.log(e.payload)),
    listen<ProgressMessage>("spg-progress", (e) => handlers.progress(e.payload)),
    listen<ExitEvent>("spg-exit", (e) => handlers.exit(e.payload)),
  ]);
}

/** Bytes of a file of a pack as an object URL (to give to <img> or <audio>) */
export async function packFileUrl(path: string, name: string): Promise<string> {
  const bytes = await api.packFile(path, name);
  const type = name.endsWith(".png")
    ? "image/png"
    : name.endsWith(".mp3")
    ? "audio/mpeg"
    : name.endsWith(".ogg")
    ? "audio/ogg"
    : name.endsWith(".wav")
    ? "audio/wav"
    : "application/octet-stream";
  return URL.createObjectURL(new Blob([bytes], { type }));
}
