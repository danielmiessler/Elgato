// Draws a Stream Deck+ and a Stream Deck XL with the plugin's own key faces, from invented
// readings, into docs/. Writes SVG, and PNG too when resvg is installed.
//   bun run mockups
import { $ } from "bun";
import { mkdirSync, writeFileSync } from "node:fs";
import { dialIcon, swatchSvg, ACCENT } from "../src/icons.ts";
import * as F from "../src/faces.ts";

const thermos: F.Thermo[] = [{ key: "living", label: "Living Room", mode: "cool", target: 22, current: 23.4 }, { key: "bedroom", label: "Bedroom", mode: "cool", target: 21.5, current: 22.1 }];
const rooms: F.Room[] = [{ name: "Living Room", anyOn: true, pct: 60 }, { name: "Kitchen", anyOn: false, pct: 0 }, { name: "Bedroom", anyOn: true, pct: 35 }, { name: "Office", anyOn: true, pct: 80 }];
const SUNSET = ["#ff6a3d", "#ff3d6e", "#ffb347", "#c13dff"], WARM = ["#ff9a3c"], NIGHT = ["#ff5a05", "#ffa758"], OCEAN = ["#2f6bff", "#22d3ee", "#7c3aed"];

const strip = (title: string, value: string, iconSvg: string, pct: number) => ({ title, value, iconSvg, pct });
const plusKeys = [
  F.modeKey("cool", thermos), F.modeKey("heat", thermos), F.modeKey("auto", thermos), F.modeKey("off", thermos),
  F.goodnightKey(), F.garageKey("closed"), F.sceneKey("Sunset", SUNSET), F.allOffKey(rooms),
];
const plusStrips = [
  strip("All rooms", "Cool 22.0° / 21.5°", dialIcon("thermo", "#FFFFFF"), 55),
  strip("Living Room", "60% · max 60%", dialIcon("bulb", ACCENT.light), 60),
  strip("Scenes · Whole house", "Sunset", swatchSvg(SUNSET), 40),
  strip("Weather", "14° · wind 12 km/h", dialIcon("wind", ACCENT.air), 0),
];
const xlKeys = [
  F.tileKey("power", { icon: "bolt", accent: ACCENT.power, value: "2.4 kW", sub: "house now" }),
  F.tileKey("battery", { value: "81%", sub: "solar 3.1 kW", battery: 81, accent: ACCENT.power }),
  F.tileKey("weather", { icon: "wind", accent: ACCENT.air, value: "14°", sub: "wind 12 km/h" }),
  F.tileKey("air", { icon: "cloud", accent: ACCENT.air, value: "CO₂ 612", sub: "living room" }),
  F.tileKey("next", { icon: "calendar", value: "09:30", sub: "Standup" }),
  F.tileKey("quakes", { value: "M2.4", sub: "38 km · 06:12", quake: 2.4 }),
  F.tileKey("machines", { icon: "server", value: "4/4", sub: "machines up" }),
  F.tileKey("budget", { icon: "spark", accent: "#D97757", value: "62%", sub: "AI budget left", gauge: 0.62 }),
  ...rooms.map((r) => F.roomKey(r.name, r)),
  F.allOffKey(rooms), F.sceneKey("Sunset", SUNSET), F.sceneKey("Relax", WARM), F.sceneKey("Nightlight", NIGHT),
  F.sceneKey("Ocean", OCEAN), F.garageKey("open"), F.goodnightKey({ ok: true, sub: "all set" }), F.tileKey("vacuum", { icon: "vacuum", accent: ACCENT.vacuum, value: "Docked", sub: "both home" }),
  F.modeKey("cool", thermos), F.modeKey("heat", thermos), F.modeKey("auto", thermos), F.modeKey("off", thermos),
  F.tileKey("studio", { icon: "mic", accent: ACCENT.studio, value: "ON AIR", sub: "recording", tone: "warn" }),
  F.tileKey("printer", { icon: "status", value: "Idle", sub: "3D printer" }),
  F.tileKey("doors", { icon: "lock", accent: ACCENT.vacuum, value: "Locked", sub: "3 doors" }),
  F.tileKey("pulse", { icon: "pulse", accent: ACCENT.indigo, value: "Dashboard", sub: "open" }),
  F.tileKey("network", { icon: "pulse", accent: ACCENT.system, value: "940 Mb", sub: "internet down" }),
  F.tileKey("fridge", { icon: "thermo", accent: ACCENT.air, value: "3.5°", sub: "fridge" }),
  F.tileKey("door", { icon: "house", accent: ACCENT.garage, value: "No one", sub: "front door" }),
  F.tileKey("plants", { icon: "cloud", accent: ACCENT.vacuum, value: "41%", sub: "soil moisture", gauge: 0.41 }),
];

const inline = (svg: string, x: number, y: number, size: number) =>
  '<svg x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" viewBox="0 0 ' + (svg.match(/viewBox="0 0 (\d+)/)?.[1] ?? 144) + " " + (svg.match(/viewBox="0 0 \d+ (\d+)/)?.[1] ?? 144) + '">' + svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "") + "</svg>";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const FONT = 'font-family="SF Pro Display, -apple-system, Helvetica Neue, Helvetica, Arial, sans-serif"';
const body = (w: number, h: number) =>
  '<defs><linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a2e"/><stop offset="1" stop-color="#141416"/></linearGradient>' +
  '<radialGradient id="kn" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#4a4a50"/><stop offset="1" stop-color="#151517"/></radialGradient></defs>' +
  '<rect x="10" y="14" width="' + (w - 20) + '" height="' + (h - 20) + '" rx="46" fill="#000" opacity="0.35"/>' +
  '<rect x="0" y="0" width="' + (w - 20) + '" height="' + (h - 24) + '" rx="44" fill="url(#bd)" stroke="#3a3a40" stroke-width="2"/>';

function plus(): string {
  const W = 1000, H = 960, K = 190, G = 26, X0 = 92, Y0 = 70;
  let s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '">' + body(W, H);
  plusKeys.forEach((k, i) => { s += inline(k, X0 + (i % 4) * (K + G), Y0 + Math.floor(i / 4) * (K + G), K); });
  const sy = Y0 + 2 * (K + G) + 6, sw = (4 * K + 3 * G) / 4, sh = 130;
  s += '<rect x="' + X0 + '" y="' + sy + '" width="' + (4 * K + 3 * G) + '" height="' + sh + '" rx="14" fill="#0b0b0d" stroke="#2c2c30"/>';
  plusStrips.forEach((st, i) => {
    const x = X0 + i * sw;
    if (i) s += '<line x1="' + x + '" y1="' + (sy + 14) + '" x2="' + x + '" y2="' + (sy + sh - 14) + '" stroke="#2c2c30"/>';
    s += inline(st.iconSvg, x + 12, sy + 30, 56);
    s += '<text x="' + (x + 76) + '" y="' + (sy + 42) + '" ' + FONT + ' font-size="15" fill="#FFFFFF" fill-opacity="0.7">' + esc(st.title) + "</text>";
    s += '<text x="' + (x + 76) + '" y="' + (sy + 74) + '" ' + FONT + ' font-size="' + (st.value.length > 16 ? 14 : st.value.length > 12 ? 16 : 19) + '" font-weight="700" fill="#FFFFFF">' + esc(st.value) + "</text>";
    s += '<rect x="' + (x + 76) + '" y="' + (sy + 92) + '" width="' + (sw - 96) + '" height="6" rx="3" fill="#FFFFFF" fill-opacity="0.15"/><rect x="' + (x + 76) + '" y="' + (sy + 92) + '" width="' + ((sw - 96) * st.pct) / 100 + '" height="6" rx="3" fill="#FFFFFF" fill-opacity="0.85"/>';
  });
  const ky = sy + sh + 90;
  for (let i = 0; i < 4; i++) { const cx = X0 + sw * i + sw / 2; s += '<circle cx="' + cx + '" cy="' + ky + '" r="56" fill="url(#kn)" stroke="#55555c" stroke-width="2"/>' + '<circle cx="' + cx + '" cy="' + ky + '" r="44" fill="none" stroke="#000" stroke-opacity="0.35" stroke-dasharray="2 5"/>'; }
  return s + "</svg>";
}

function xl(): string {
  const K = 150, G = 22, X0 = 70, Y0 = 62, W = X0 * 2 + 8 * K + 7 * G + 20, H = Y0 * 2 + 4 * K + 3 * G + 24;
  let s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '">' + body(W, H);
  xlKeys.slice(0, 32).forEach((k, i) => { s += inline(k, X0 + (i % 8) * (K + G), Y0 + Math.floor(i / 8) * (K + G), K); });
  return s + "</svg>";
}

mkdirSync("docs", { recursive: true });
writeFileSync("docs/stream-deck-plus.svg", plus());
writeFileSync("docs/stream-deck-xl.svg", xl());
if ((await $`command -v resvg`.nothrow().quiet()).exitCode === 0) {
  await $`resvg -w 1000 docs/stream-deck-plus.svg docs/stream-deck-plus.png`;
  await $`resvg -w 1600 docs/stream-deck-xl.svg docs/stream-deck-xl.png`;
  console.log("Wrote docs/stream-deck-plus.{svg,png} and docs/stream-deck-xl.{svg,png}");
} else console.log("Wrote the SVGs to docs/ (install resvg for PNGs)");
