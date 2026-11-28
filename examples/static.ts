// The smallest tile: print whatever you pass in. Useful for trying a layout.
//   bun examples/static.ts --icon bolt --value Hello --sub "edit me"
const args = process.argv.slice(2);
const arg = (n: string, d = "") => { const i = args.indexOf("--" + n); if (i < 0) return d; const out: string[] = []; for (const a of args.slice(i + 1)) { if (a.startsWith("--")) break; out.push(a); } return out.join(" ") || d; };
console.log(JSON.stringify({ icon: arg("icon", "status"), value: arg("value", "Hello"), sub: arg("sub") || undefined }));
export {};
