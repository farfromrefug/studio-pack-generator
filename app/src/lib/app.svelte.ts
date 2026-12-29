import { api } from "./api";
import type { ConfigInfo, EffectiveSettings, MadePack } from "./types";

export type Page = "configs" | "templates" | "packs" | "cache" | "settings";

/** State shared by the pages */
class AppState {
  page = $state<Page>("configs");
  settings = $state<EffectiveSettings | null>(null);
  configs = $state<ConfigInfo[]>([]);
  /** the zips each config made, that are still on the disk */
  madePacks = $state<Record<string, MadePack[]>>({});
  /** the config to open in the editor */
  selectedConfig = $state<string | null>(null);
  /** the output folder the Packs and the Cache pages look at */
  outputFolder = $state<string>("");
  notice = $state<{ kind: "info" | "error"; text: string } | null>(null);
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  async init() {
    this.settings = await api.getSettings();
    try {
      this.outputFolder = localStorage.getItem("outputFolder") || this.settings.defaultOutputFolder;
    } catch {
      this.outputFolder = this.settings.defaultOutputFolder;
    }
    await this.refreshConfigs();
  }

  async refreshConfigs() {
    this.configs = await api.listConfigs();
    await this.refreshMadePacks();
  }

  async refreshMadePacks() {
    try {
      this.madePacks = await api.madePacks();
    } catch { /* the marks are a hint */ }
  }

  setOutputFolder(folder: string) {
    this.outputFolder = folder;
    try {
      localStorage.setItem("outputFolder", folder);
    } catch { /* storage unavailable */ }
  }

  /** The folders the user may want to look at : the ones of the configs and the default one */
  get knownOutputFolders(): string[] {
    const folders = new Set<string>();
    if (this.settings) folders.add(this.settings.defaultOutputFolder);
    for (const c of this.configs) if (c.outputFolder) folders.add(c.outputFolder);
    if (this.outputFolder) folders.add(this.outputFolder);
    return [...folders];
  }

  show(text: string, kind: "info" | "error" = "info") {
    this.notice = { kind, text };
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => (this.notice = null), kind === "error" ? 8000 : 3500);
  }

  fail(e: unknown) {
    this.show(String(e), "error");
  }

  open(page: Page, config?: string) {
    this.page = page;
    if (config) this.selectedConfig = config;
  }
}

export const app = new AppState();
