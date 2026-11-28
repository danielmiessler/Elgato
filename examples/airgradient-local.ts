// CO2 and temperature from an AirGradient monitor's local API (enable it in the AirGradient app).
//   bun examples/airgradient-local.ts --host airgradient.local --label "living room"
const args = process.argv.slice(2);
const arg = (n: string, d: string) => { const i = args.indexOf("--" + n); if (i < 0) return d; const out: string[] = []; for (const a of args.slice(i + 1)) { if (a.startsWith("--")) break; out.push(a); } return out.join(" ") || d; };
const r = await fetch("http://" + arg("host", "airgradient.local") + "/measures/current", { signal: AbortSignal.timeout(5000) });
if (!r.ok) throw new Error("monitor returned " + r.status);
const j = (await r.json()) as { rco2?: number };
const co2 = Math.round(j.rco2 ?? 0);
console.log(JSON.stringify({ icon: "cloud", accent: co2 > 1200 ? "#FF453A" : co2 > 900 ? "#FFD60A" : "#40C8E0", value: "CO₂ " + co2, sub: arg("label", "indoor"), tone: co2 > 1200 ? "warn" : "normal" }));
export {};
