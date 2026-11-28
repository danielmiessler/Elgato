// The Stream Deck plugin. Stream Deck starts it with -port, -pluginUUID and -registerEvent;
// it talks to the decks over a local WebSocket (SDK v2) and to your devices directly.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { loadConfig, matterDir, type Config } from "./config.ts";
import { Climate } from "./matter.ts";
import { Hue, capAt, type HueRoom, type HueScene } from "./hue.ts";
import { Cover } from "./esphome.ts";
import { parseFace, runCommand, type CommandFace } from "./command.ts";
import { dialIcon, swatchSvg, ACCENT } from "./icons.ts";
import * as F from "./faces.ts";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const port = arg("-port"), uuid = arg("-pluginUUID"), registerEvent = arg("-registerEvent");
const LOG = homedir() + "/Library/Logs/elgato-home.log";
let cfg: Config = {};
// The log is private to you, and never carries the Hue key.
const log = (s: string) => {
  const key = cfg.hue?.key;
  try { appendFileSync(LOG, new Date().toISOString() + " " + (key ? s.split(key).join("<hue-key>") : s) + "\n", { mode: 0o600 }); } catch {}
};
// The installer writes the checkout path here, so tile commands like "bun examples/x.ts" resolve.
const REPO = (() => { const f = join(dirname(process.execPath), "..", "repo.txt"); return existsSync(f) ? readFileSync(f, "utf8").trim() : homedir(); })();

let configError = "";
try { cfg = loadConfig(); } catch (e) { configError = String(e); }
if (configError) log("config: " + configError);
const climate = new Climate(matterDir(cfg));
const hue = cfg.hue ? new Hue(cfg.hue.bridge, cfg.hue.key) : undefined;
const cover = cfg.garage ? new Cover(cfg.garage.host, cfg.garage.entity) : undefined;

// What the decks are showing.
let thermos: F.Thermo[] = [], climateOk = false;
let rooms: HueRoom[] = [];
const sceneCache = new Map<string, HueScene[]>();
let garage: string | undefined;
const tileFaces = new Map<string, { face?: CommandFace; error?: string; at: number }>();
let goodnight: { ok: boolean; sub: string } | undefined;
let goodnightTimer: ReturnType<typeof setTimeout> | undefined;
const dropped = new Set<string>();
let tempSel = "all", tempPending: number | undefined, tempTimer: ReturnType<typeof setTimeout> | undefined;
let lightIdx = 0, lightPending: number | undefined, lightTimer: ReturnType<typeof setTimeout> | undefined;
let sceneScope: "house" | "room" = "house", sceneIdx = 0, housePage = 0;

type Instance = { action: string; settings: Record<string, string>; encoder: boolean };
const instances = new Map<string, Instance>();
const busy = new Set<string>();

const ws = new WebSocket("ws://127.0.0.1:" + port);
const send = (event: string, context: string, payload?: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event, context, payload })); };
const img = (svg: string) => "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");

const lightRooms = () => [...(cfg.hue?.lightRooms ?? []), "all"];
const lightRoom = () => lightRooms()[lightIdx % lightRooms().length]!;
const capNow = (room: string) => {
  if ((cfg.hue?.exclude ?? []).map((x) => x.toLowerCase()).includes(room.toLowerCase())) return 100;
  const d = new Date();
  return capAt(cfg.hue?.bands ?? [], d.getHours() * 60 + d.getMinutes());
};
const sceneGroup = () => (sceneScope === "house" || lightRoom() === "all" ? "all" : lightRoom());
const roomOf = (name: string) => (name === "all" ? { name: "all", anyOn: rooms.some((r) => r.anyOn), pct: Math.max(0, ...rooms.filter((r) => r.anyOn).map((r) => r.pct)) } : rooms.find((r) => r.name.toLowerCase() === name.toLowerCase()));

// ── Drawing ───────────────────────────────────────────────────────────────
function keyFace(i: Instance, ctx: string): string {
  if (busy.has(ctx)) return F.tileKey(i.action, { value: "…", sub: "working", tone: "busy", icon: "status" });
  switch (i.action) {
    case "cool": case "heat": case "auto": case "off": return F.modeKey(i.action as F.Mode, thermos);
    case "room": return F.roomKey(i.settings.room ?? "?", roomOf(i.settings.room ?? ""));
    case "alloff": return F.allOffKey(rooms);
    case "scene": return F.sceneKey(i.settings.scene ?? "?", sceneCache.get("all")?.find((s) => s.name.toLowerCase() === (i.settings.scene ?? "").toLowerCase())?.colors);
    case "garage": return F.garageKey(garage);
    case "goodnight": return F.goodnightKey(goodnight);
    case "tile": { const t = tileFaces.get(i.settings.tile ?? ""); return F.tileKey(i.settings.tile ?? "tile", t?.face, t?.error); }
  }
  return F.tileKey(i.action);
}

function dialFace(i: Instance) {
  switch (i.action) {
    case "temperature": return { ...F.tempStrip(tempSel, thermos, climateOk, tempPending), icon: img(dialIcon("thermo", "#FFFFFF")) };
    case "lights": {
      const room = lightRoom(), r = roomOf(room), c = capNow(room);
      const pct = lightPending ?? (r?.anyOn ? r.pct : 0);
      return { title: room === "all" ? "Whole house" : room, value: (lightPending !== undefined ? "→ " : "") + (pct ? pct + "%" : "Off") + (c < 100 ? " · max " + c + "%" : ""), icon: img(dialIcon("bulb", ACCENT.light)), indicator: { value: pct, opacity: 1 } };
    }
    case "scenes": {
      const list = sceneCache.get(sceneGroup()) ?? [], s = list[sceneIdx];
      return { title: "Scenes · " + (sceneGroup() === "all" ? "Whole house" : sceneGroup()), value: s?.name ?? (hue ? "Loading…" : "No Hue"), icon: img(swatchSvg(s?.colors ?? [])), indicator: { value: list.length > 1 ? Math.round((sceneIdx / (list.length - 1)) * 100) : 0, opacity: 1 } };
    }
    case "house": {
      const pages = cfg.houseDial ?? [];
      const name = pages[housePage % Math.max(1, pages.length)];
      const t = name ? tileFaces.get(name) : undefined;
      return { title: name ?? "House", value: t?.face ? t.face.value + (t.face.sub ? " · " + t.face.sub : "") : t?.error ? "No reply" : "–", icon: img(dialIcon(t?.face?.icon ?? "house", t?.face?.accent ?? ACCENT.system)), indicator: { value: t?.face?.gauge !== undefined ? Math.round(t.face.gauge * 100) : 0, opacity: 1 } };
    }
  }
  return { title: i.action, value: "" };
}

function render() {
  for (const [ctx, i] of instances) {
    if (i.encoder) send("setFeedback", ctx, dialFace(i));
    else send("setImage", ctx, { image: img(keyFace(i, ctx)), target: 0 });
  }
}

// ── Reading ───────────────────────────────────────────────────────────────
const used = (a: string) => [...instances.values()].some((i) => i.action === a);
const usedTiles = () => new Set([...[...instances.values()].filter((i) => i.action === "tile").map((i) => i.settings.tile!), ...(used("house") ? cfg.houseDial ?? [] : [])]);

// Reconnect attempts run in the background, at most once a minute, never two at a time.
let reconnecting = false, lastReconnect = 0;
function maybeReconnect() {
  if (reconnecting || !climate.missing() || Date.now() - lastReconnect < 60_000) return;
  reconnecting = true; lastReconnect = Date.now();
  climate.connect(20_000).catch(() => {}).finally(() => { reconnecting = false; readClimate().then(render); });
}

async function readClimate() {
  try {
    maybeReconnect(); // a thermostat that was offline at startup joins when it is back, in the background
    const rs = await climate.read();
    thermos = rs.map((r) => ({ key: r.key, label: r.label, mode: r.mode, target: r.target, current: r.current }));
    climateOk = rs.some((r) => r.online);
  } catch (e) { climateOk = false; log("climate read: " + String(e).slice(0, 160)); }
}
async function readHue() {
  if (!hue) return;
  try { rooms = await hue.rooms(); } catch (e) { log("hue read: " + String(e).slice(0, 160)); }
  for (const g of ["all", sceneGroup()]) if (!sceneCache.has(g)) {
    try { sceneCache.set(g, await hue.scenes(g === "all" ? "" : g)); } catch (e) { log("scenes: " + String(e).slice(0, 160)); }
  }
}
async function readGarage() { if (cover) garage = await cover.read().then((r) => r.state).catch(() => undefined); }
async function readTiles(force = false) {
  await Promise.all([...usedTiles()].map(async (name) => {
    const spec = cfg.tiles?.[name]; if (!spec) return;
    const prev = tileFaces.get(name);
    if (!force && prev && Date.now() - prev.at < (spec.every ?? 60) * 1000) return;
    try { tileFaces.set(name, { face: parseFace(await runCommand(spec.command, REPO)), at: Date.now() }); }
    catch (e) { tileFaces.set(name, { error: String(e).slice(0, 120), at: Date.now() }); log("tile " + name + ": " + String(e).slice(0, 160)); }
  }));
}
async function refresh(force = false) {
  await Promise.allSettled([readClimate(), readHue(), readGarage(), readTiles(force)]);
  render();
}

// ── Actions ───────────────────────────────────────────────────────────────
async function withBusy(ctx: string, fn: () => Promise<void>) {
  if (busy.has(ctx)) return;
  busy.add(ctx); render();
  try { await fn(); send("showOk", ctx); }
  catch (e) { log("action failed: " + String(e).slice(0, 200)); send("showAlert", ctx); }
  finally { busy.delete(ctx); await refresh(); }
}

async function keyDown(ctx: string, i: Instance) {
  switch (i.action) {
    case "cool": case "heat": case "auto": case "off":
      return withBusy(ctx, async () => {
        if (!thermos.length) throw new Error("no thermostats joined or reachable");
        const results = await Promise.allSettled(thermos.map((t) => climate.setMode(t.key, i.action as F.Mode)));
        if (results.some((r) => r.status === "rejected")) throw new Error("a thermostat refused the mode");
      });
    case "room": return withBusy(ctx, async () => {
      const room = i.settings.room; if (!room) throw new Error("this key has no room setting"); if (!hue) throw new Error("no hue");
      const r = roomOf(room), cap = capNow(room);
      if (r?.anyOn) await hue.setOn(room, false);
      else if (cap < 100) await hue.setBrightness(room, cap); // switched on at the hour's cap, never brighter
      else await hue.setOn(room, true);
    });
    case "alloff": return withBusy(ctx, async () => { if (!hue) throw new Error("no hue"); await hue.setOn("all", false); });
    case "scene": return withBusy(ctx, async () => { if (!hue) throw new Error("no hue"); if (!i.settings.scene) throw new Error("this key has no scene setting"); await hue.recall(i.settings.scene, "all", cfg.hue?.exclude); });
    case "garage": return withBusy(ctx, async () => {
      if (!cover) throw new Error("no garage configured");
      const now = await cover.read();
      await cover.move(now.state === "closed" ? "open" : "close"); // the only place the door is ever opened
    });
    case "goodnight": return withBusy(ctx, runGoodnight);
    case "tile": {
      const spec = cfg.tiles?.[i.settings.tile ?? ""];
      if (!spec?.press) { await readTiles(true); render(); return; }
      return withBusy(ctx, async () => { await runCommand(spec.press!, REPO); tileFaces.delete(i.settings.tile!); });
    }
  }
}

async function runGoodnight() {
  const g = cfg.goodnight ?? {};
  const failed: string[] = [];
  const step = (name: string, p: Promise<unknown>) => p.catch((e) => { failed.push(name); log("goodnight " + name + ": " + String(e).slice(0, 160)); });
  const steps: Promise<unknown>[] = [];
  const want = g.thermostat;
  if (want) steps.push(...thermos.map((t) => step(t.label, (async () => {
    await climate.setMode(t.key, want.mode);
    if (want.target !== undefined && want.mode !== "off") await climate.setTarget(t.key, want.target);
  })())));
  if (hue && g.lightsOff) steps.push(step("Lights", (async () => {
    await hue.setOn("all", false);
    if (g.nightScene) await hue.recall(g.nightScene.scene, g.nightScene.room);
  })()));
  else if (hue && g.nightScene) steps.push(step(g.nightScene.scene, hue.recall(g.nightScene.scene, g.nightScene.room)));
  if (cover && g.closeGarage) steps.push(step("Garage", (async () => { const s = (await cover.read()).state; if (s !== "closed" && s !== "closing") await cover.move("close"); })()));
  for (const c of g.commands ?? []) steps.push(step("Command", runCommand(c, REPO)));
  await Promise.all(steps);
  await Bun.sleep(1500);
  // Judge from fresh reads only: a read that fails counts as a miss, never as the last known state.
  const [tRead, rRead, gRead] = await Promise.allSettled([climate.read(), hue ? hue.rooms() : Promise.resolve([]), cover ? cover.read() : Promise.resolve(undefined)]);
  // Every joined thermostat is judged, offline ones included: one marked offline is a miss even if its cached state looks right.
  const freshThermos = tRead.status === "fulfilled" ? tRead.value : [];
  const freshRooms = rRead.status === "fulfilled" ? rRead.value : [];
  const freshGarage = gRead.status === "fulfilled" ? gRead.value?.state : undefined;
  if (gRead.status === "fulfilled") garage = freshGarage;
  if (rRead.status === "fulfilled") rooms = freshRooms;
  const misses = [...new Set(F.goodnightMisses({
    thermostats: freshThermos, wantMode: want?.mode, wantTarget: want?.mode === "off" ? undefined : want?.target,
    rooms: freshRooms, keepOn: g.nightScene?.room, garage: freshGarage, wantGarageClosed: !!(cover && g.closeGarage),
    lightsOff: !!(hue && g.lightsOff), failed,
  }))];
  await readClimate();
  goodnight = misses.length ? { ok: false, sub: misses[0]! + (misses.length > 1 ? " +" + (misses.length - 1) : "") } : { ok: true, sub: "all set" };
  if (goodnightTimer) clearTimeout(goodnightTimer);
  goodnightTimer = setTimeout(() => { goodnight = undefined; render(); }, 10 * 60_000);
  if (misses.length) throw new Error("goodnight left " + misses.join(", "));
}

function rotate(ctx: string, i: Instance, ticks: number) {
  if (i.action === "temperature") {
    const live = (tempSel === "all" ? thermos : thermos.filter((t) => t.key === tempSel)).filter((t) => t.mode && t.mode !== "off" && t.target !== undefined);
    if (!climateOk || !live.length) { send("showAlert", ctx); return; }
    tempPending = F.nextTarget(tempPending ?? live[0]!.target!, ticks);
    if (tempTimer) clearTimeout(tempTimer);
    tempTimer = setTimeout(commitTemp, 900);
  } else if (i.action === "lights") {
    const room = lightRoom(), r = roomOf(room);
    lightPending = F.lightStep(lightPending ?? (r?.anyOn ? r.pct : 0), ticks, capNow(room));
    if (lightTimer) clearTimeout(lightTimer);
    lightTimer = setTimeout(commitLight, 700);
  } else if (i.action === "scenes") sceneIdx = F.wrapStep(sceneIdx, ticks, (sceneCache.get(sceneGroup()) ?? []).length);
  else if (i.action === "house") housePage = F.wrapStep(housePage, ticks, (cfg.houseDial ?? []).length);
  render();
}

async function commitTemp() {
  tempTimer = undefined; const t = tempPending; if (t === undefined) return;
  const targets = (tempSel === "all" ? thermos : thermos.filter((x) => x.key === tempSel)).filter((x) => x.mode && x.mode !== "off");
  const results = await Promise.allSettled(targets.map((x) => climate.setTarget(x.key, t)));
  log("target " + t + " -> " + results.map((r) => r.status).join(","));
  if (tempPending === t) tempPending = undefined; // a turn made during the write keeps its value
  await refresh();
}
async function commitLight() {
  lightTimer = undefined; const p = lightPending; if (p === undefined || !hue) return;
  try { await hue.setBrightness(lightRoom(), p); } catch (e) { log("lights: " + String(e).slice(0, 160)); }
  if (lightPending === p) lightPending = undefined;
  await refresh();
}

async function push(ctx: string, i: Instance) {
  if (i.action === "temperature") {
    if (tempTimer) { clearTimeout(tempTimer); await commitTemp(); }
    const order = ["all", ...thermos.map((t) => t.key)];
    tempSel = order[(order.indexOf(tempSel) + 1) % order.length]!;
  } else if (i.action === "lights") {
    if (lightTimer) { clearTimeout(lightTimer); await commitLight(); }
    lightIdx = (lightIdx + 1) % lightRooms().length;
    if (sceneScope === "room") { sceneIdx = 0; await readHue(); }
  } else if (i.action === "scenes") {
    const s = (sceneCache.get(sceneGroup()) ?? [])[sceneIdx];
    if (!s || !hue) { send("showAlert", ctx); return; }
    try { await hue.recall(s.name, sceneGroup(), sceneGroup() === "all" ? cfg.hue?.exclude : []); send("showOk", ctx); } catch (e) { log("scene: " + String(e)); send("showAlert", ctx); }
  } else await refresh(true);
  render();
}

async function tap(i: Instance) {
  if (i.action === "scenes") { sceneScope = sceneScope === "house" ? "room" : "house"; sceneIdx = 0; render(); await readHue(); }
  else await refresh(true);
  render();
}

// ── Wiring ────────────────────────────────────────────────────────────────
ws.onopen = async () => {
  ws.send(JSON.stringify({ event: registerEvent, uuid }));
  log("registered");
  reconnecting = true; lastReconnect = Date.now(); // no background reconnect while startup is still connecting
  try {
    await climate.start();
    climate.onChange = () => { readClimate().then(render); };
    await climate.connect();
    log("matter: " + climate.rooms().map((r) => r.label).join(", "));
  }
  catch (e) { log("matter: " + String(e).slice(0, 200)); }
  finally { reconnecting = false; }
  await refresh(true);
};
ws.onmessage = async (m) => {
  const msg = JSON.parse(String(m.data));
  const action = String(msg.action ?? "").split(".").pop() ?? "";
  const i = instances.get(msg.context);
  switch (msg.event) {
    case "willAppear":
      instances.set(msg.context, { action, settings: msg.payload?.settings ?? {}, encoder: msg.payload?.controller === "Encoder" });
      render(); readTiles().then(render);
      break;
    case "willDisappear": instances.delete(msg.context); break;
    case "didReceiveSettings": if (i) { i.settings = msg.payload?.settings ?? {}; render(); } break;
    case "keyDown": if (i) await keyDown(msg.context, i); break;
    case "dialRotate": if (i) rotate(msg.context, i, msg.payload?.ticks ?? 0); break;
    case "dialDown": if (i) await push(msg.context, i); break;
    case "touchTap": if (i) await tap(i); break;
    case "deviceDidDisconnect": dropped.add(msg.device); break;
    case "deviceDidConnect":
      // After a USB drop, Stream Deck may not reattach actions to a running plugin; exiting makes it relaunch the plugin cleanly.
      if (dropped.has(msg.device)) { log("deck reconnected: restarting"); setTimeout(() => process.exit(0), 500); }
      break;
  }
};
ws.onclose = async () => { await climate.close().catch(() => {}); process.exit(0); };
setInterval(() => refresh(), 15_000);
