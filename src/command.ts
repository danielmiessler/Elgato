// Command tiles: any key can show anything you can script. Your command prints one line of
// JSON and the key draws it. Fields (all optional except value):
//   { "value": "6.8 kW", "sub": "house now", "icon": "bolt", "accent": "#FFD60A",
//     "tone": "normal|active|warn|busy|idle", "gauge": 0.5, "battery": 67, "quake": 2.2, "swatch": ["#ff0000"] }
import { homedir } from "node:os";
import type { FaceOpts } from "./icons.ts";

export type CommandFace = { value: string; sub?: string; icon?: string; accent?: string; tone?: FaceOpts["tone"]; gauge?: number; battery?: number; quake?: number; swatch?: string[] };
const TONES = ["normal", "active", "warn", "busy", "idle"];

/** Reads the last JSON line a command printed. Anything else is an error, never a guess. */
export function parseFace(stdout: string): CommandFace {
  const line = stdout.trim().split("\n").reverse().find((l) => l.trim().startsWith("{"));
  if (!line) throw new Error("command printed no JSON");
  const j = JSON.parse(line);
  if (typeof j.value !== "string" && typeof j.value !== "number") throw new Error("command JSON has no value");
  const face: CommandFace = { value: String(j.value) };
  if (typeof j.sub === "string") face.sub = j.sub;
  if (typeof j.icon === "string") face.icon = j.icon;
  if (typeof j.accent === "string" && /^#[0-9a-fA-F]{3,8}$/.test(j.accent)) face.accent = j.accent;
  if (TONES.includes(j.tone)) face.tone = j.tone;
  const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined);
  const gauge = num(j.gauge, 0, 1), battery = num(j.battery, 0, 100), quake = num(j.quake, 0, 10);
  if (gauge !== undefined) face.gauge = gauge;
  if (battery !== undefined) face.battery = battery;
  if (quake !== undefined) face.quake = quake;
  if (Array.isArray(j.swatch)) face.swatch = j.swatch.filter((c: unknown) => typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c as string)).slice(0, 6);
  return face;
}

/** Run a command through the shell (it is your own config, so it may use pipes). On timeout the
 *  command is killed and the call fails at once, even if a child still holds the output pipe. */
export async function runCommand(command: string, cwd: string, timeoutMs = 30_000): Promise<string> {
  // Stream Deck starts plugins with a bare PATH, so add the usual places bun and friends live.
  const PATH = [process.env.PATH, "/opt/homebrew/bin", "/usr/local/bin", homedir() + "/.bun/bin"].filter(Boolean).join(":");
  const p = Bun.spawn(["/bin/sh", "-c", command], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, PATH } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("timed out after " + timeoutMs / 1000 + " s")); }, timeoutMs); });
  try {
    const [out, err, code] = await Promise.race([Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]), timeout]);
    if (code !== 0) throw new Error("exit " + code + ": " + (err || out).trim().slice(0, 200));
    return out;
  } finally { clearTimeout(timer); }
}
