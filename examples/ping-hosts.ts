// How many of your machines answer a ping. Pass hostnames or IPs.
//   bun examples/ping-hosts.ts nas.local printer.local
const hosts = process.argv.slice(2);
const up = (await Promise.all(hosts.map(async (h) => (await Bun.spawn(["ping", "-c", "1", "-t", "2", h], { stdout: "ignore", stderr: "ignore" }).exited) === 0))).filter(Boolean).length;
console.log(JSON.stringify({ icon: "server", value: up + "/" + hosts.length, sub: "machines up", tone: up < hosts.length ? "warn" : "normal" }));
export {};
