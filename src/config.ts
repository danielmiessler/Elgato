// Everything about your house lives in one JSON file, never in the code.
// Default path: ~/.config/elgato/config.json (override with ELGATO_CONFIG).
import { homedir } from "node:os";
import { existsSync, readFileSync } from "node:fs";

export type Band = { start: string; maxPct: number };
export type TileSpec = { command: string; every?: number; press?: string };
export type Slot = { action: string; settings?: Record<string, string> };
export type DeckLayout = { page: string; keys?: Record<string, Slot>; dials?: Record<string, Slot> };

export type Config = {
  /** Where the Matter controller keeps its fabric keys. Treat it as a secret. */
  matterStorage?: string;
  hue?: { bridge: string; key: string; bands?: Band[]; exclude?: string[]; lightRooms?: string[] };
  garage?: { host: string; entity?: string };
  goodnight?: {
    thermostat?: { mode: "heat" | "cool" | "auto" | "off"; target?: number };
    lightsOff?: boolean;
    nightScene?: { scene: string; room: string };
    closeGarage?: boolean;
    commands?: string[];
  };
  /** Named tiles: each runs a command that prints one JSON face (see README). */
  tiles?: Record<string, TileSpec>;
  /** Pages on the House dial, by tile name. */
  houseDial?: string[];
  decks?: { plus?: DeckLayout; xl?: DeckLayout };
};

export const CONFIG_PATH = process.env.ELGATO_CONFIG ?? homedir() + "/.config/elgato/config.json";
export const expand = (p: string) => (p.startsWith("~/") ? homedir() + p.slice(1) : p);

export function loadConfig(path = CONFIG_PATH): Config {
  if (!existsSync(path)) throw new Error("No config at " + path + ". Copy config.example.json there and fill in your own devices.");
  const c = JSON.parse(readFileSync(path, "utf8")) as Config;
  if (c.hue && (!c.hue.bridge || !c.hue.key)) throw new Error("hue needs bridge and key");
  if (c.garage && !c.garage.host) throw new Error("garage needs host");
  for (const [name, t] of Object.entries(c.tiles ?? {})) if (!t.command) throw new Error("tile " + name + " has no command");
  return c;
}

export const matterDir = (c: Config) => expand(c.matterStorage ?? "~/.config/elgato/matter");
