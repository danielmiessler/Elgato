// Current temperature and wind from Open-Meteo (free, no key).
//   bun examples/open-meteo.ts --lat 47.61 --lon -122.33
const num = (n: string, d: number) => { const i = process.argv.indexOf("--" + n); return i > 0 ? Number(process.argv[i + 1]) : d; };
const u = "https://api.open-meteo.com/v1/forecast?latitude=" + num("lat", 0) + "&longitude=" + num("lon", 0) + "&current=temperature_2m,wind_speed_10m,precipitation";
const res = await fetch(u, { signal: AbortSignal.timeout(10_000) });
if (!res.ok) throw new Error("Open-Meteo returned " + res.status);
const c = ((await res.json()) as any).current;
console.log(JSON.stringify({ icon: c.precipitation > 0 ? "cloud" : "wind", accent: "#40C8E0", value: Math.round(c.temperature_2m) + "°", sub: "wind " + Math.round(c.wind_speed_10m) + " km/h" }));
export {};
