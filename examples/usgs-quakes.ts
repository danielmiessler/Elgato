// Newest earthquake within a radius in the last week, from the USGS public feed (no key).
//   bun examples/usgs-quakes.ts --lat 47.61 --lon -122.33 --km 100
const num = (n: string, d: number) => { const i = process.argv.indexOf("--" + n); return i > 0 ? Number(process.argv[i + 1]) : d; };
const lat = num("lat", 0), lon = num("lon", 0), km = num("km", 100);
const r = await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson", { signal: AbortSignal.timeout(10_000) });
if (!r.ok) throw new Error("USGS returned " + r.status);
const j = (await r.json()) as { features: { properties: { mag: number; time: number }; geometry: { coordinates: [number, number, number] } }[] };
const dist = (a: number, b: number, c: number, d: number) => { const R = 6371, t = Math.PI / 180, x = Math.sin(((c - a) * t) / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(((d - b) * t) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const near = j.features.map((f) => ({ mag: f.properties.mag, time: f.properties.time, km: dist(lat, lon, f.geometry.coordinates[1], f.geometry.coordinates[0]) })).filter((q) => q.km <= km && q.mag != null).sort((a, b) => b.time - a.time)[0];
if (!near) console.log(JSON.stringify({ icon: "wave", value: "Quiet", sub: "no quakes 7 d", quake: 0 }));
else {
  const hhmm = new Date(near.time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  console.log(JSON.stringify({ icon: "wave", value: "M" + near.mag.toFixed(1), sub: Math.round(near.km) + " km · " + hhmm, quake: near.mag, tone: near.mag >= 4 ? "warn" : "normal" }));
}
export {};
