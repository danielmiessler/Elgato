// Pure pieces of the plugin: dial maths, key faces and the touch-strip text. No I/O here,
// so all of it is unit-tested.
import { face, batteryArt, bulbArt, quakeArt, garageArt, ACCENT, type FaceOpts } from "./icons.ts";
import type { CommandFace } from "./command.ts";

export type Mode = "off" | "heat" | "cool" | "auto";
export type Thermo = { key: string; label: string; mode?: Mode; target?: number; current?: number };
export type Room = { name: string; anyOn: boolean; pct: number };

export const TEMP_MIN = 10, TEMP_MAX = 32, TEMP_STEP = 0.5, LIGHT_STEP = 5;
const fmt = (t?: number) => (t === undefined ? "–" : t.toFixed(1) + "°");
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One dial turn on the temperature dial: half a degree per click, clamped. */
export function nextTarget(from: number, ticks: number): number {
  const t = Math.round((from + ticks * TEMP_STEP) / TEMP_STEP) * TEMP_STEP;
  return Math.min(TEMP_MAX, Math.max(TEMP_MIN, t));
}
/** One dial turn on the lights dial: 5% per click, never below 0 or above the cap in force. */
export function lightStep(from: number, ticks: number, cap: number): number {
  const t = Math.round((from + ticks * LIGHT_STEP) / LIGHT_STEP) * LIGHT_STEP;
  return Math.min(cap, Math.max(0, t));
}
/** Browsing a list on a dial only moves an index; it wraps both ways and never writes. */
export function wrapStep(index: number, ticks: number, count: number): number {
  if (count === 0) return 0;
  return (((index + ticks) % count) + count) % count;
}

const MODE_ICON: Record<Mode, string> = { cool: "snow", heat: "flame", auto: "auto", off: "poweroff" };
const MODE_COLOR: Record<Mode, string> = { cool: ACCENT.cool, heat: ACCENT.heat, auto: ACCENT.auto, off: ACCENT.off };

/** A mode key: filled when every thermostat is in that mode, a hint when only some are. */
export function modeKey(mode: Mode, rooms: Thermo[]): string {
  const on = rooms.filter((r) => r.mode === mode).length;
  const all = on === rooms.length && rooms.length > 0, some = on > 0 && !all;
  const sub = all ? (mode === "off" ? "all off" : rooms.map((r) => fmt(r.target)).join(" · ")) : some ? on + " of " + rooms.length : rooms.length ? "all rooms" : "not paired";
  return face({ icon: MODE_ICON[mode], accent: MODE_COLOR[mode], value: cap1(mode), sub, tone: all ? "active" : rooms.length ? "normal" : "idle" });
}

/** The temperature dial's strip. */
export function tempStrip(selection: string, rooms: Thermo[], ok: boolean, pending?: number) {
  const sel = selection === "all" ? rooms : rooms.filter((r) => r.key === selection);
  const title = (selection === "all" ? "All rooms" : sel[0]?.label ?? selection) + (sel.length === 1 && sel[0]!.current !== undefined ? " · " + fmt(sel[0]!.current) + " now" : "");
  if (!ok) return { title, value: rooms.length ? "No reply" : "Not paired", indicator: { value: 0, opacity: 0.2 } };
  const modes = [...new Set(sel.map((r) => r.mode))];
  const value = pending !== undefined ? "→ " + fmt(pending)
    : modes.length === 1 && modes[0] === "off" ? "Off"
    : (modes.length === 1 ? cap1(modes[0] ?? "–") : "Mixed") + " " + [...new Set(sel.map((r) => fmt(r.target)))].join(" / ");
  const shown = pending ?? sel.find((r) => r.target !== undefined)?.target;
  return { title, value, indicator: { value: shown === undefined ? 0 : Math.round(((shown - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * 100), opacity: 1 } };
}

export const roomKey = (name: string, r?: Room) => r
  ? face({ icon: "", art: bulbArt(r.pct, r.anyOn, ACCENT.light), accent: ACCENT.light, value: r.anyOn ? r.pct + "%" : "Off", sub: name, tone: r.anyOn ? "active" : "normal" })
  : face({ icon: "bulb", accent: ACCENT.light, value: "–", sub: name, tone: "idle" });

export const allOffKey = (rooms: Room[]) => { const n = rooms.filter((r) => r.anyOn).length; return face({ icon: "poweroff", accent: ACCENT.light, value: "All off", sub: n ? n + " rooms on" : "house dark" }); };

export const sceneKey = (name: string, colors?: string[]) => face({ icon: /night|moon/i.test(name) ? "moon" : "sparkle", accent: ACCENT.scene, value: name, sub: "whole house", swatch: colors?.length ? colors : undefined });

export function garageKey(state?: string): string {
  if (!state) return face({ icon: "garage", accent: ACCENT.garage, value: "Garage", sub: "no reply", tone: "idle" });
  const moving = state === "opening" || state === "closing";
  return face({ icon: "", art: garageArt(state, state === "closed" ? ACCENT.garage : "#FFFFFF"), accent: ACCENT.garage, value: cap1(state), sub: "garage", tone: state === "closed" ? "normal" : moving ? "busy" : "warn" });
}

export const goodnightKey = (result?: { ok: boolean; sub: string }) =>
  face({ icon: "night", accent: ACCENT.night, value: "Goodnight", sub: result?.sub ?? "set the house", tone: result ? (result.ok ? "active" : "warn") : "normal" });

/** A command tile's face from the JSON its command printed. */
export function tileKey(name: string, f?: CommandFace, error?: string): string {
  if (error) return face({ icon: "status", accent: ACCENT.system, value: cap1(name), sub: "no reply", tone: "idle" });
  if (!f) return face({ icon: "status", accent: ACCENT.system, value: cap1(name), sub: "–", tone: "idle" });
  const opts: FaceOpts = { icon: f.icon ?? "status", accent: f.accent ?? ACCENT.system, value: f.value, sub: f.sub, tone: f.tone, gauge: f.gauge, swatch: f.swatch };
  if (f.battery !== undefined) opts.art = batteryArt(f.battery);
  if (f.quake !== undefined) opts.art = quakeArt(f.quake, f.tone === "warn" ? "#FF453A" : opts.accent);
  return face(opts);
}

/** What a Goodnight press left undone, from the read-backs, as short names for the key. */
export function goodnightMisses(r: { thermostats: { label: string; mode?: string; target?: number; online?: boolean }[]; wantMode?: string; wantTarget?: number; rooms: Room[]; keepOn?: string; garage?: string; wantGarageClosed?: boolean; lightsOff?: boolean; failed?: string[] }): string[] {
  const miss: string[] = [...(r.failed ?? [])];
  if (r.wantMode && !r.thermostats.length) miss.push("Thermostats");
  if (r.lightsOff && !r.rooms.length) miss.push("Lights");
  if (r.wantMode) for (const t of r.thermostats) {
    const targetOk = r.wantTarget === undefined || (t.target !== undefined && Math.abs(t.target - r.wantTarget) <= 0.25);
    if (t.online === false || t.mode !== r.wantMode || !targetOk) miss.push(t.label);
  }
  if (r.lightsOff) { const lit = r.rooms.filter((x) => x.anyOn && x.name.toLowerCase() !== (r.keepOn ?? "").toLowerCase()); if (lit.length) miss.push(lit[0]!.name + (lit.length > 1 ? " +" + (lit.length - 1) : "")); }
  if (r.wantGarageClosed && r.garage !== "closed" && r.garage !== "closing") miss.push("Garage");
  return miss;
}
