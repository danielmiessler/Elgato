// Build the plugin, install it into Stream Deck, and add your layout to a Stream Deck+ and/or
// XL as a new page (or fill the empty keys of a page with that name). Profiles are backed up
// first, and a key you already set up is never replaced. macOS only.
//   bun run setup
import { $ } from "bun";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, cpSync } from "node:fs";
import { loadConfig } from "../src/config.ts";
import { fillPage, MODELS, PLUGIN_UUID, type Page } from "./layout.ts";

const cfg = loadConfig();
const SD = homedir() + "/Library/Application Support/com.elgato.StreamDeck";
const dest = SD + "/Plugins/" + PLUGIN_UUID + ".sdPlugin";
const APP = "Elgato Stream Deck";
const isRunning = async () => (await $`pgrep -f "Elgato Stream Deck.app/Contents/MacOS/Stream Deck"`.nothrow().quiet()).exitCode === 0;

// Stream Deck rewrites profiles from memory when it quits, so stop it before touching them.
const pids = (await $`pgrep -f "Elgato Stream Deck.app/Contents/MacOS/Stream Deck"`.nothrow().text()).trim();
if (pids) {
  await $`kill -TERM ${pids.split("\n")}`.nothrow();
  for (let i = 0; i < 40 && (await isRunning()); i++) await Bun.sleep(250);
  if (await isRunning()) {
    console.error("Stream Deck is still running after 10 s, so the profiles were not touched. Quit it and run setup again.");
    process.exit(1);
  }
}

await $`mkdir -p ${dest}/bin`;
await $`bun build --compile ./src/plugin.ts --outfile ${dest}/bin/plugin`;
await $`codesign --force -s - ${dest}/bin/plugin`; // macOS refuses an unsigned compiled binary; ad-hoc is enough
await $`cp -R plugin/. ${dest}/`;
writeFileSync(dest + "/repo.txt", process.cwd() + "\n"); // tile commands run from this checkout
console.log("Installed plugin to " + dest);

const profiles = SD + "/ProfilesV3";
if (!existsSync(profiles)) {
  console.error("No Stream Deck profiles at " + profiles + ". Open Stream Deck once with your deck connected, then run setup again.");
  process.exit(1);
}
// Every profile for a deck model gets the page; the new page becomes the current one only where it was created.
for (const [deck, layout] of Object.entries(cfg.decks ?? {})) {
  if (!layout) continue;
  const models = MODELS[deck as keyof typeof MODELS] ?? [];
  for (const dir of readdirSync(profiles).filter((d) => d.endsWith(".sdProfile"))) {
    const manPath = profiles + "/" + dir + "/manifest.json";
    const man = JSON.parse(readFileSync(manPath, "utf8"));
    if (!models.includes(man.Device?.Model)) continue;
    const backup = "./.profile-backup/" + dir + "-" + new Date().toISOString().replace(/[:.]/g, "");
    mkdirSync("./.profile-backup", { recursive: true });
    cpSync(profiles + "/" + dir, backup, { recursive: true });
    const pagesDir = profiles + "/" + dir + "/Profiles";
    man.Pages ??= {};
    man.Pages.Pages ??= [];
    let id: string | undefined = man.Pages.Pages.find((p: string) => {
      const f = pagesDir + "/" + p.toUpperCase() + "/manifest.json";
      return existsSync(f) && JSON.parse(readFileSync(f, "utf8")).Name === layout.page;
    });
    let page: Page;
    if (id) page = JSON.parse(readFileSync(pagesDir + "/" + id.toUpperCase() + "/manifest.json", "utf8"));
    else {
      id = randomUUID();
      page = { Name: layout.page, Icon: "", Controllers: [{ Type: "Keypad", Actions: {} }, ...(deck === "plus" ? [{ Type: "Encoder" as const, Actions: {} }] : [])] };
      mkdirSync(pagesDir + "/" + id.toUpperCase() + "/Images", { recursive: true });
      man.Pages.Pages.push(id);
      man.Pages.Current = id;
      writeFileSync(manPath, JSON.stringify(man));
    }
    const added = fillPage(page, layout, randomUUID);
    writeFileSync(pagesDir + "/" + id.toUpperCase() + "/manifest.json", JSON.stringify(page));
    console.log(deck + " (" + dir + "): page \"" + layout.page + "\", filled " + added.length + " slots; backup in " + backup);
  }
}

await $`open -g -a ${APP} --args --runinbk`;
console.log("Stream Deck restarted. Log: ~/Library/Logs/elgato-home.log");
