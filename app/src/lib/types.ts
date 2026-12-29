export type Settings = {
  cliCommand?: string;
  configsDir?: string;
  defaultOutputFolder?: string;
  ttsCachePath?: string;
};

export type EffectiveSettings = {
  cliCommand: string;
  defaultCliCommand: string;
  configsDir: string;
  scriptsDir: string;
  defaultOutputFolder: string;
  ttsCachePath: string | null;
  platform: string;
};

export type ConfigInfo = {
  name: string;
  path: string;
  modified: number;
  valid: boolean;
  storyPath: string | null;
  outputFolder: string | null;
};

export type PackInfo = {
  path: string;
  fileName: string;
  size: number;
  modified: number;
  uuid: string | null;
  title: string | null;
  description: string | null;
  version: number | null;
  podcast: boolean;
  audiobook: boolean;
  nightMode: boolean;
  stageCount: number;
  hasThumbnail: boolean;
  error: string | null;
};

/** A zip made by a config */
export type MadePack = {
  path: string;
  size: number;
  modified: number;
};

export type CacheKind = "tts-cache" | "work-folder" | "download" | "pack-folder";

export type CacheEntry = {
  kind: CacheKind;
  name: string;
  path: string;
  size: number;
  modified: number;
};

export type ToolInfo = {
  name: string;
  purpose: string;
  found: boolean;
  version: string | null;
};

/** The JSON config of the CLI : the keys are the options of the CLI */
export type SpgConfig = Record<string, unknown>;
