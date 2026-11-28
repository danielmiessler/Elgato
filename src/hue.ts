// Philips Hue, straight to the bridge's local API (v1). No cloud, no hub app in between.
import type { Band } from "./config.ts";

export type HueRoom = { id: string; name: string; anyOn: boolean; pct: number };
export type HueScene = { id: string; name: string; group: string; colors?: string[] };

/** The brightness cap in force at a given minute of the day: the latest band that has started, else the last one (from yesterday). */
export function capAt(bands: Band[], minute: number): number {
  if (!bands.length) return 100;
  const ms = bands.map((b) => ({ start: toMinute(b.start), maxPct: b.maxPct })).sort((a, b) => a.start - b.start);
  let cur = ms[ms.length - 1]!;
  for (const b of ms) if (b.start <= minute) cur = b;
  return cur.maxPct;
}
export const toMinute = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

/** Rough sRGB hex for a Hue light state (xy or ct), good enough for a swatch. */
export function stateHex(s: { xy?: [number, number]; ct?: number; on?: boolean }): string {
  if (s.on === false) return "#000000";
  let r: number, g: number, b: number;
  if (s.xy && s.xy[1] > 0) {
    const [x, y] = s.xy, Y = 1, X = (Y / y) * x, Z = (Y / y) * (1 - x - y);
    r = X * 1.656492 - Y * 0.354851 - Z * 0.255038; g = -X * 0.707196 + Y * 1.655397 + Z * 0.036152; b = X * 0.051713 - Y * 0.121364 + Z * 1.01153;
  } else {
    const k = 1e6 / (s.ct && s.ct > 0 ? s.ct : 370) / 100;
    r = k <= 66 ? 1 : 1.29 * Math.pow(k - 60, -0.1332); g = k <= 66 ? 0.39 * Math.log(k) - 0.63 : 1.13 * Math.pow(k - 60, -0.0755); b = k >= 66 ? 1 : k <= 19 ? 0 : 0.543 * Math.log(k - 10) - 1.196;
  }
  const m = Math.max(r, g, b, 1e-6);
  const hex = (v: number) => Math.round(Math.min(1, Math.max(0, v / m)) * 255).toString(16).padStart(2, "0");
  return "#" + hex(r) + hex(g) + hex(b);
}

/** Rooms and zones from the bridge's groups and lights, with the average brightness of the lights that are on. */
export function roomsFrom(groups: Record<string, any>, lights: Record<string, any>): HueRoom[] {
  return Object.entries(groups)
    .filter(([, g]) => g.type === "Room" || g.type === "Zone")
    .map(([id, g]) => {
      const on = (g.lights as string[]).map((l) => lights[l]).filter((l) => l?.state?.on);
      const pct = on.length ? Math.round((on.reduce((s, l) => s + (l.state.bri ?? 0), 0) / on.length / 254) * 100) : 0;
      return { id, name: g.name, anyOn: !!g.state?.any_on, pct };
    });
}

export class Hue {
  constructor(private bridge: string, private key: string) {}
  private base() { return "http://" + this.bridge + "/api/" + this.key; }
  /** Errors never carry the application key, which sits in every URL. */
  private redact(e: unknown): Error { return new Error(String(e instanceof Error ? e.message : e).split(this.key).join("<hue-key>")); }
  private async call(path: string, init?: RequestInit) {
    try { return await fetch(this.base() + path, { ...init, signal: AbortSignal.timeout(6000) }); }
    catch (e) { throw this.redact(e); }
  }
  private async get(path: string) {
    const r = await this.call(path);
    if (!r.ok) throw new Error("hue " + path + " " + r.status);
    const j = await r.json();
    if (Array.isArray(j) && j[0]?.error) throw new Error("hue: " + j[0].error.description);
    return j;
  }
  private async put(path: string, body: unknown) {
    const r = await this.call(path, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
    if (!r.ok) throw new Error("hue " + path + " " + r.status);
    const j = await r.json();
    if (Array.isArray(j) && j.some((x: any) => x.error)) throw new Error("hue: " + j.find((x: any) => x.error).error.description);
  }

  async rooms(): Promise<HueRoom[]> { const [g, l] = await Promise.all([this.get("/groups"), this.get("/lights")]); return roomsFrom(g, l); }
  private async groupId(name: string): Promise<string> {
    if (name === "all") return "0"; // group 0 is every light the bridge knows
    const g = await this.get("/groups");
    const id = Object.entries<any>(g).find(([, x]) => x.name.toLowerCase() === name.toLowerCase())?.[0];
    if (!id) throw new Error("no Hue room named " + name);
    return id;
  }
  async setOn(room: string, on: boolean) { await this.put("/groups/" + (await this.groupId(room)) + "/action", { on }); }
  async setBrightness(room: string, pct: number) {
    const bri = Math.round((Math.max(0, Math.min(100, pct)) / 100) * 254);
    await this.put("/groups/" + (await this.groupId(room)) + "/action", bri === 0 ? { on: false } : { on: true, bri });
  }
  /** Scenes for one room or zone (by name), with up to five swatch colours each. */
  async scenes(room: string, colors = true): Promise<HueScene[]> {
    const [groups, scenes] = await Promise.all([this.get("/groups"), this.get("/scenes")]);
    const gid = room && room !== "all" ? Object.entries<any>(groups).find(([, x]) => x.name.toLowerCase() === room.toLowerCase())?.[0] : undefined;
    if (room && room !== "all" && !gid) throw new Error("no Hue room named " + room);
    let picked = Object.entries<any>(scenes).filter(([, s]) => s.type === "GroupScene" && (!gid || s.group === gid));
    // For the whole house, keep one scene per name: the one that covers the most lights.
    if (!gid) picked = [...new Map(picked.sort((a, b) => (a[1].lights?.length ?? 0) - (b[1].lights?.length ?? 0)).map((e) => [e[1].name, e])).values()];
    const rows: HueScene[] = picked
      .map(([id, s]) => ({ id, name: s.name, group: groups[s.group]?.name ?? s.group }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (colors) for (const row of rows) {
      const full = await this.get("/scenes/" + row.id).catch(() => undefined);
      row.colors = [...new Set(Object.values<any>(full?.lightstates ?? {}).filter((s) => s.on !== false).map(stateHex))].slice(0, 5);
    }
    return rows;
  }
  /** Recall a scene by name: on one room, or across the house ("all"), skipping any rooms you exclude. */
  async recall(name: string, room: string, exclude: string[] = []) {
    const [groups, scenes] = await Promise.all([this.get("/groups"), this.get("/scenes")]);
    const gid = room === "all" ? undefined : Object.entries<any>(groups).find(([, x]) => x.name.toLowerCase() === room.toLowerCase())?.[0];
    if (room !== "all" && !gid) throw new Error("no Hue room named " + room);
    const matches = Object.entries<any>(scenes).filter(([, s]) => s.type === "GroupScene" && s.group && s.name.toLowerCase() === name.toLowerCase() && (!gid || s.group === gid));
    if (!matches.length) throw new Error("no scene " + name + (gid ? " on " + room : ""));
    // For the whole house prefer the scene that covers the most lights.
    const [sid, scene] = matches.sort((a, b) => (b[1].lights?.length ?? 0) - (a[1].lights?.length ?? 0))[0]!;
    const spared = new Set(Object.values<any>(groups).filter((g) => exclude.map((e) => e.toLowerCase()).includes(g.name.toLowerCase())).flatMap((g) => g.lights));
    if (!spared.size || !(scene.lights ?? []).some((l: string) => spared.has(l))) return this.put("/groups/" + scene.group + "/action", { scene: sid });
    const full = await this.get("/scenes/" + sid);
    for (const [lid, st] of Object.entries<any>(full.lightstates ?? {})) if (!spared.has(lid)) await this.put("/lights/" + lid + "/state", st);
  }
  /** Lower any light that is on above the cap; never raise or switch on a light. */
  async applyCap(maxPct: number, exclude: string[] = []) {
    const [groups, lights] = await Promise.all([this.get("/groups"), this.get("/lights")]);
    const spared = new Set(Object.values<any>(groups).filter((g) => exclude.map((e) => e.toLowerCase()).includes(g.name.toLowerCase())).flatMap((g) => g.lights));
    const cap = Math.round((maxPct / 100) * 254);
    for (const [lid, l] of Object.entries<any>(lights)) if (l.state?.on && (l.state.bri ?? 0) > cap && !spared.has(lid)) await this.put("/lights/" + lid + "/state", { bri: cap });
  }
}
