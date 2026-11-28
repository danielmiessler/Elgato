// Key faces for both decks: a pictogram that says what the key is, a live visual where the key
// has state (a battery that fills, a bulb that glows, a scene's own colours, a gauge), the value,
// and one short line. 144×144 SVG; icons are drawn on a 24-unit grid.

export type Tone = "normal" | "active" | "warn" | "busy" | "idle";
export const ACCENT = {
  power: "#FFD60A", air: "#40C8E0", light: "#FFB340", scene: "#BF5AF2", system: "#64D2FF",
  indigo: "#7D7AFF", garage: "#FF9F0A", night: "#5E5CE6", studio: "#FF453A", vacuum: "#30D158",
  cool: "#2F8CFF", heat: "#FF7A1A", auto: "#2EBD6B", off: "#8E8E93",
};

const P = (d: string) => '<path d="' + d + '"/>';
export const ICONS: Record<string, string> = {
  bolt: '<path d="M13 2 4 14h7l-1 8 10-13h-7z" fill="currentColor" stroke="none"/>',
  wind: P("M3 8h10a3 3 0 1 0-3-3") + P("M3 12h15a3 3 0 1 1-3 3") + P("M3 16h7"),
  cloud: P("M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 10.5 3.8 3.8 0 0 0 7 18z"),
  bulb: P("M9 18h6") + P("M10 21h4") + P("M12 3a6 6 0 0 0-3.8 10.6c.6.6.8 1.3.8 2.4h6c0-1.1.2-1.8.8-2.4A6 6 0 0 0 12 3z"),
  poweroff: P("M12 3v8") + P("M6.3 6.8a8 8 0 1 0 11.4 0"),
  sparkle: P("M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z") + P("M19 15.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"),
  moon: P("M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z"),
  night: P("M17 15.5A7 7 0 1 1 8.5 5 5.8 5.8 0 0 0 17 15.5z") + P("M17.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z") + P("M20.5 9l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z"),
  wave: P("M2 12h3.5l2-5 3 11 3-14 3 13 2-5H22"),
  gps: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>' + P("M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"),
  server: '<rect x="3" y="3.5" width="18" height="7" rx="2"/><rect x="3" y="13.5" width="18" height="7" rx="2"/>' + P("M7 7h.01M7 17h.01M11 7h6M11 17h6"),
  spark: P("M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"),
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/>' + P("M3 10h18M8 3v4M16 3v4"),
  pulse: P("M2 12h4l3-7 4 14 3-7h6"),
  vacuum: '<circle cx="12" cy="12" r="9"/>' + P("M5.2 8.5h13.6") + '<circle cx="12" cy="14" r="2.2"/>',
  garage: P("M3 21V9.5L12 3l9 6.5V21") + P("M6.5 21v-8.5h11V21"),
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/>' + P("M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"),
  snow: P("M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7") + P("M9.5 3.5 12 5.5l2.5-2M9.5 20.5 12 18.5l2.5 2"),
  flame: P("M12 22c3.9 0 7-2.9 7-7 0-3.6-2.5-5.5-3.6-8.6-.9 1.9-1.9 2.8-3 2.9.2-2.4-.8-4.8-2.9-6.8.1 4.1-4.5 6.2-4.5 12.5 0 4.1 3.1 7 7 7z"),
  auto: P("M20 12a8 8 0 0 1-13.9 5.4M4 12a8 8 0 0 1 13.9-5.4") + P("M18 2.8v3.9h-3.9M6 21.2v-3.9h3.9"),
  thermo: P("M14 14.8V4.5a2 2 0 0 0-4 0v10.3a4 4 0 1 0 4 0z") + P("M12 10v7"),
  house: P("M3 11 12 3.5 21 11") + P("M5.5 9.5V20.5h13V9.5") + P("M10 20.5v-5.5h4v5.5"),
  play: '<path d="M8 4.5 19.5 12 8 19.5z" fill="currentColor" stroke="none"/>',
  fast: '<path d="M3 5l8.5 7L3 19zM12.5 5 21 12l-8.5 7z" fill="currentColor" stroke="none"/>',
  delta: P("M12 3.5 2.8 20h18.4z") + P("M12 10v4.5M12 17.5h.01"),
  compass: '<circle cx="12" cy="12" r="9.5"/><path d="M15.8 8.2 13.5 13.5 8.2 15.8 10.5 10.5z" fill="currentColor"/>',
  eye: P("M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z") + '<circle cx="12" cy="12" r="3"/>',
  status: '<circle cx="12" cy="12" r="9.5"/>' + P("M12 7v5.5l3.5 2"),
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/>' + P("M8 10.5V7.5a4 4 0 0 1 8 0v3"),
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = 'font-family="SF Pro Display, -apple-system, Helvetica Neue, Helvetica, Arial, sans-serif"';

/** One icon at (x, y) with size s, stroked in colour c. */
export function icon(name: string, x: number, y: number, s: number, c: string, sw = 2): string {
  return '<g transform="translate(' + x + " " + y + ") scale(" + s / 24 + ')" fill="none" stroke="' + c + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" color="' + c + '">' + (ICONS[name] ?? "") + "</g>";
}

export type FaceOpts = {
  icon: string; accent: string; value: string; sub?: string; tone?: Tone;
  /** 0..1 for a gauge ring around the icon */ gauge?: number;
  /** a live drawing in place of the plain icon */ art?: string;
  /** colours for a scene background */ swatch?: string[];
};

/** A whole key face. */
export function face(o: FaceOpts): string {
  const tone = o.tone ?? "normal";
  const a = tone === "warn" ? "#FF453A" : tone === "busy" ? "#FFD60A" : tone === "idle" ? "#636366" : o.accent;
  // Gradient ids are made unique per face so many faces can share one SVG document (the mockups).
  const uid = "f" + Math.abs([...(a + (o.swatch ?? []).join("") + o.value)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)).toString(36);
  let bg = '<rect width="144" height="144" rx="26" fill="#121216"/>';
  if (o.swatch?.length) {
    const stops = o.swatch.map((c, i) => '<stop offset="' + (o.swatch!.length === 1 ? 0 : i / (o.swatch!.length - 1)) + '" stop-color="' + c + '"/>').join("");
    bg += '<defs><linearGradient id="' + uid + 'sw" x1="0" y1="0" x2="1" y2="1">' + stops + '</linearGradient></defs><rect width="144" height="144" rx="26" fill="url(#' + uid + 'sw)" opacity="0.9"/><rect width="144" height="144" rx="26" fill="#000" opacity="0.28"/>';
  } else if (tone === "active" || tone === "warn") {
    bg += '<rect width="144" height="144" rx="26" fill="' + a + '" opacity="0.30"/>';
  } else {
    bg += '<defs><linearGradient id="' + uid + 'tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '" stop-opacity="0.22"/><stop offset="0.6" stop-color="' + a + '" stop-opacity="0"/></linearGradient></defs><rect width="144" height="144" rx="26" fill="url(#' + uid + 'tb)"/>';
  }
  const border = '<rect x="2.5" y="2.5" width="139" height="139" rx="24" fill="none" stroke="' + a + '" stroke-width="' + (tone === "active" || tone === "warn" || tone === "busy" ? 5 : 2) + '" opacity="' + (tone === "normal" ? 0.45 : 1) + '"/>';
  const ink = o.swatch?.length || tone === "active" || tone === "warn" ? "#FFFFFF" : a;
  const art = o.art ?? icon(o.icon, 46, 14, 52, ink, 2.2);
  let ring = "";
  if (o.gauge !== undefined) {
    const g = Math.max(0, Math.min(1, o.gauge)), r = 34, cx = 72, cy = 40, len = 2 * Math.PI * r;
    ring = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="6"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + a + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + (len * g).toFixed(1) + " " + len.toFixed(1) + '" transform="rotate(-90 ' + cx + " " + cy + ')"/>';
  }
  const vsize = o.value.length > 9 ? 21 : o.value.length > 6 ? 25 : 29;
  const value = '<text x="72" y="' + (o.sub ? 104 : 112) + '" ' + FONT + ' font-size="' + vsize + '" font-weight="700" text-anchor="middle" fill="#FFFFFF">' + esc(o.value) + "</text>";
  const sub = o.sub ? '<text x="72" y="128" ' + FONT + ' font-size="16" font-weight="500" text-anchor="middle" fill="#FFFFFF" fill-opacity="0.72">' + esc(o.sub) + "</text>" : "";
  return '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">' + bg + border + ring + art + value + sub + "</svg>";
}

/** A battery that fills to pct. */
export function batteryArt(pct: number): string {
  const c = pct < 20 ? "#FF453A" : pct < 45 ? "#FFD60A" : "#30D158";
  const w = Math.max(2, Math.round((pct / 100) * 50));
  return '<rect x="40" y="22" width="58" height="34" rx="7" fill="none" stroke="#FFFFFF" stroke-width="3"/><rect x="99" y="32" width="6" height="14" rx="2" fill="#FFFFFF"/>' +
    '<rect x="44" y="26" width="' + w + '" height="26" rx="4" fill="' + c + '"/>';
}

/** A bulb that glows in proportion to brightness. */
export function bulbArt(pct: number, on: boolean, accent: string): string {
  const glow = on ? '<circle cx="72" cy="36" r="' + (20 + pct * 0.14).toFixed(1) + '" fill="' + accent + '" opacity="' + (0.15 + pct / 250).toFixed(2) + '"/>' : "";
  const fill = on ? '<path d="M12 3a6 6 0 0 0-3.8 10.6c.6.6.8 1.3.8 2.4h6c0-1.1.2-1.8.8-2.4A6 6 0 0 0 12 3z" fill="' + accent + '" stroke="none" opacity="' + (0.35 + pct / 160).toFixed(2) + '"/>' : "";
  return glow + '<g transform="translate(46 14) scale(' + 52 / 24 + ')" fill="none" stroke="' + (on ? "#FFFFFF" : "#8E8E93") + '" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' + fill + ICONS.bulb + "</g>";
}

/** A seismogram whose swing grows with magnitude. */
export function quakeArt(mag: number, c: string): string {
  const amp = Math.min(22, 5 + mag * 5);
  const pts = [[20, 40], [40, 40], [48, 40 - amp * 0.5], [56, 40 + amp], [66, 40 - amp], [76, 40 + amp * 0.8], [86, 40 - amp * 0.6], [94, 40 + amp * 0.3], [102, 40], [124, 40]];
  return '<polyline points="' + pts.map((p) => p.join(",")).join(" ") + '" fill="none" stroke="' + c + '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>';
}

/** The garage with its door drawn open or shut. */
export function garageArt(state: string | undefined, c: string): string {
  const open = state && state !== "closed";
  const slats = open ? '<path d="M6.5 12.5h11M6.5 14.5h11" />' : '<path d="M6.5 12.5h11M6.5 15.2h11M6.5 17.9h11"/>';
  return '<g transform="translate(46 14) scale(' + 52 / 24 + ')" fill="none" stroke="' + c + '" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' + ICONS.garage + slats + "</g>";
}

/** A 72×72 icon for a dial's touch strip. */
export function dialIcon(name: string, c: string): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">' + icon(name, 12, 12, 48, c, 2.2) + "</svg>";
}

/** A scene swatch for a dial's strip icon: one vertical stripe per colour. */
export function swatchSvg(colors: string[]): string {
  const cs = colors.length ? colors : ["#3A3A3C"];
  const w = 72 / cs.length;
    const id = "c" + Math.abs([...cs.join("")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)).toString(36);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><clipPath id="' + id + '"><rect width="72" height="72" rx="14"/></clipPath><g clip-path="url(#' + id + ')">' +
    cs.map((c, i) => '<rect x="' + (i * w).toFixed(2) + '" y="0" width="' + (w + 0.5).toFixed(2) + '" height="72" fill="' + c + '"/>').join("") + "</g></svg>";
}
