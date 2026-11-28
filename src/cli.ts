#!/usr/bin/env bun
// elgato: pair and drive thermostats over Matter, and check your Hue and garage config.
//   elgato pair <key> <label>                   join a thermostat; asks for the 11-digit setup code (turn on pairing mode in your current app first)
//   elgato status                               every joined thermostat: current, target, mode
//   elgato mode <key|all> <off|heat|cool|auto>
//   elgato temp <key|all> <°C>
//   elgato hue                                  rooms and brightness from your bridge
//   elgato scenes [room]                        scenes, with swatch colours
//   elgato garage                               the door's state
//   elgato tile <name>                          run one tile's command and show what the key would draw
// Run one at a time: the Matter controller holds a lock while the Stream Deck plugin runs.
import { loadConfig, matterDir, type Config } from "./config.ts";
import { Climate, type Mode } from "./matter.ts";
import { Hue } from "./hue.ts";
import { Cover } from "./esphome.ts";
import { parseFace, runCommand } from "./command.ts";

const [cmd, a, b, ...rest] = process.argv.slice(2);
// Thermostat commands work before you have a config file; the others need one.
const MATTER_ONLY = ["pair", "status", "mode", "temp"];
if (!cmd || cmd === "help" || cmd === "--help") { console.log("usage: elgato pair|status|mode|temp|hue|scenes|garage|tile ..."); process.exit(0); }
let cfg: Config = {};
try { cfg = loadConfig(); } catch (e) { if (!MATTER_ONLY.includes(cmd)) { console.error(String(e instanceof Error ? e.message : e)); process.exit(2); } }
const fmt = (n?: number) => (n === undefined ? "–" : n.toFixed(1) + "°C");

async function withClimate<T>(fn: (c: Climate) => Promise<T>): Promise<T> {
  const c = new Climate(matterDir(cfg));
  await c.start();
  try { if (cmd !== "pair") await c.connect(); return await fn(c); } finally { await c.close(); }
}

switch (cmd) {
  case "pair": {
    // The setup code is read from a prompt (or a pipe), never argv, so it stays out of shell history and the process list.
    if (!a) throw new Error("usage: elgato pair <key> <label>");
    if (/^[\d\s-]{11,}$/.test(a)) throw new Error("pair takes <key> <label> now and asks for the code, so it stays out of your shell history");
    const label = [b, ...rest].filter(Boolean).join(" ") || a;
    const code = (prompt("Matter setup code for " + label + " (11 or 21 digits):") ?? "").replace(/[\s-]/g, "");
    if (!/^(\d{11}|\d{21})$/.test(code)) throw new Error("that is not an 11- or 21-digit Matter setup code");
    const id = await withClimate((c) => c.pair(code, a, label));
    console.log("Joined " + label + " as node " + id);
    break;
  }
  case "status": {
    const rs = await withClimate((c) => c.read());
    if (!rs.length) console.log("No thermostats joined yet. Run: elgato pair <key> <label>");
    for (const r of rs) console.log(r.label + ": current " + fmt(r.current) + ", target " + fmt(r.target) + ", mode " + (r.mode ?? "–") + (r.online ? "" : " (offline)"));
    break;
  }
  case "mode": case "temp": {
    if (!a || !b) throw new Error("usage: elgato " + cmd + " <key|all> <value>");
    await withClimate(async (c) => {
      const keys = a === "all" ? c.rooms().map((r) => r.key) : [a];
      if (!keys.length) throw new Error("no thermostats joined yet: run elgato pair first");
      for (const k of keys) cmd === "mode" ? await c.setMode(k, b as Mode) : await c.setTarget(k, Number(b));
      for (const r of await c.read()) console.log(r.label + ": target " + fmt(r.target) + ", mode " + r.mode);
    });
    break;
  }
  case "hue": {
    if (!cfg.hue) throw new Error("no hue section in your config");
    for (const r of await new Hue(cfg.hue.bridge, cfg.hue.key).rooms()) console.log(r.name.padEnd(18) + (r.anyOn ? r.pct + "%" : "off"));
    break;
  }
  case "scenes": {
    if (!cfg.hue) throw new Error("no hue section in your config");
    for (const s of await new Hue(cfg.hue.bridge, cfg.hue.key).scenes(a ?? "")) console.log(s.group.padEnd(18) + s.name.padEnd(22) + (s.colors ?? []).join(" "));
    break;
  }
  case "garage": {
    if (!cfg.garage) throw new Error("no garage section in your config");
    console.log("Garage door: " + (await new Cover(cfg.garage.host, cfg.garage.entity).read()).state);
    break;
  }
  case "tile": {
    const spec = cfg.tiles?.[a ?? ""];
    if (!spec) throw new Error("no tile named " + a);
    console.log(JSON.stringify(parseFace(await runCommand(spec.command, process.cwd())), null, 2));
    break;
  }
  default:
    console.log("usage: elgato pair|status|mode|temp|hue|scenes|garage|tile ...");
}
