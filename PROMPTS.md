# Prompts: have your own agent build it

Each prompt below stands on its own. Paste one into Claude Code, Codex or any coding agent that can run commands on your Mac. They describe what done looks like and the traps we hit, and leave the how to the agent. Fill in the angle-bracket parts with your own details, or tell the agent to ask you for them.

The traps listed in each prompt are real: every one of them cost us time on the first build.

## 1. The whole thing

```text
Build me a Stream Deck plugin for macOS that turns my <Stream Deck+ / Stream Deck XL> into a live control panel for my house.

Done looks like this:
- Every key is drawn from the current state of a device: a thermostat mode key is filled when my thermostats are in that mode; a room key shows a bulb that glows with that room's brightness; a scene key is painted in that scene's colours; a garage key shows open, closed or moving.
- Every key has a pictogram that says what it is, one colour per category, the value large and one short line under it. Faces are 144x144 SVGs sent with setImage.
- On a Stream Deck+, the dials change the temperature (half a degree per click), the brightness of a room (5% per click) and the scene, and the touch strip shows what will be set before it is sent. Pressing a dial switches room; the change is sent about a second after I stop turning.
- One Goodnight key sets the house for the night (thermostats, lights, garage), then reads every device back and turns red naming whatever did not end up in the night state.
- Any key can also show something I can script: a command that prints one JSON line like {"value":"6.8 kW","sub":"house now","icon":"bolt"}.
- Every address, key and room comes from a config file in ~/.config; nothing about my house is in the code.
- It keeps working when my Mac's screen is locked, and nothing goes through a vendor cloud.
- An install script builds the plugin, installs it, and adds a new page to my deck without replacing any key I already have.

My devices: <thermostat brand and how they're set up today, e.g. "two Matter thermostats in Apple Home">, <Hue bridge or other lights>, <garage controller, e.g. "ratgdo running ESPHome">, <anything else>.

Use Bun and TypeScript, Stream Deck SDK v2 over the local WebSocket (the app starts the plugin with -port, -pluginUUID and -registerEvent), and compile the plugin to a single binary with bun build --compile.

Traps we already hit:
- Stream Deck rewrites its profile files from memory when it quits. Stop the app (SIGTERM, wait for it to exit) before editing anything under ~/Library/Application Support/com.elgato.StreamDeck/ProfilesV3, then start it again with: open -g -a "Elgato Stream Deck" --args --runinbk
- macOS kills an unsigned compiled binary on launch: codesign --force -s - the binary after every build.
- The Stream Deck+ model id in profile manifests is 20GBD9901, and the XL is 20GAT9901 (20GAT9902 for the newer XL). Keypad slots are "col,row"; Stream Deck+ dials are Encoder slots "0,0" to "3,0". The $B1 dial layout takes title, value, icon and indicator in setFeedback.
- Stream Deck starts plugins with a bare PATH, so any command you run from the plugin needs /opt/homebrew/bin and ~/.bun/bin added.
- After a USB reconnect Stream Deck may not reattach actions to a running plugin; exiting on deviceDidConnect after a drop makes it relaunch cleanly.
- Apple Home has no API. Driving thermostats through Shortcuts.app is fragile (Home actions take fixed values, the accessory picker opens in a separate window automation can't see, and Shortcuts won't run while the Mac is locked). Use Matter multi-admin instead: with matter.js, join each thermostat as an extra controller using the setup code my home app shows when I turn on pairing mode. The home app keeps working beside it, and the plugin reads and writes the thermostat on the local network.

Prove it before telling me it works: unit tests for the dial maths and every parser; a contact sheet PNG of every key face rendered from the SVGs you send (resvg works), which you look at yourself; and a read of each device after one real action.
```

## 2. Thermostats over Matter

```text
Write a small TypeScript module and CLI (Bun) that controls my Matter thermostats directly, as an extra Matter admin, so my current app (<Apple Home / Google Home / vendor app>) keeps working alongside it.

Done looks like this:
- "pair <key> <label>" joins a thermostat: it asks for the setup code my current app shows when I turn on pairing mode (read from a prompt, never a command-line argument, so it stays out of shell history), and remembers my label for it.
- "status" prints, for every joined thermostat: current temperature, target, mode, and whether it answered.
- "mode <key|all> <off|heat|cool|auto>" and "temp <key|all> <°C>" change it and print the result read back from the device.
- In heat mode the target is the heating setpoint; in cool, the cooling setpoint; in auto, both setpoints move together and keep their gap, changed in the order that never makes them cross the thermostat's minimum gap. Off refuses a target change.
- It runs with no internet, and with the Mac's screen locked.
- The fabric's keys live in one directory that is created 0700.

Use matter.js (@matter/main and @project-chip/matter.js) with its CommissioningController, discovery over the network with the short discriminator from the code (no Bluetooth needed when the device is already on Wi-Fi or Thread through a border router). Thermostat cluster values are hundredths of a degree; SystemMode is off=0, auto=1, cool=3, heat=4. The cluster may be on a child endpoint, so search the device tree for it.

Trap: matter.js storage takes a lock, so only one process can use the fabric at a time. Make the error say so plainly.

Prove it with a unit test of the auto-mode setpoint maths, then pair one thermostat, run status, and make one harmless write (setting the mode it already has) and read it back.
```

## 3. Hue lights and scenes

```text
Write a TypeScript client for my Philips Hue bridge's local API (v1, http://<bridge>/api/<key>/...) with no cloud and no extra dependencies.

Done looks like this:
- rooms(): every room and zone with whether any light is on and the average brightness (0-100) of the lights that are on.
- setOn(room, on), setBrightness(room, pct); "all" means every light (group 0).
- scenes(room): the scenes for a room or zone, each with up to five swatch colours converted from the scene's light states (xy or colour temperature to hex). For the whole house, one scene per name: the one covering the most lights.
- recall(scene, room, exclude): applies a scene, and can leave some rooms untouched (apply light by light when an excluded room's lights are in the scene).
- A brightness cap by time of day from a list like [{start:"07:00",maxPct:80},{start:"22:00",maxPct:15}] (the band in force before the first start is the last one, from the night before), and applyCap(), which only lowers lights that are on and never switches a light on.
- Bridge errors (the API answers 200 with [{error:...}]) become thrown errors with the bridge's description.

Prove it with unit tests of the cap, the room averaging and the colour conversion, then list my rooms and scenes against the real bridge.
```

## 4. The garage door

```text
Write a TypeScript client for a garage door exposed as a cover by an ESPHome device (<ratgdo / your controller>) with web_server enabled.

Done looks like this:
- read() returns open, closed, opening, closing or stopped from GET http://<host>/cover/<id> ({state, current_operation, position}); an unknown shape is an error, never a guess.
- move("open" | "close") sends POST /cover/<id>/open or /close, then reads until the door reports moving or done, up to six seconds, and fails if it never does.
- Nothing ever opens the door except an explicit call to move("open"); no other function, retry or "set the house" routine calls it.

Prove it with a unit test of the parser over each state, and one real read. Don't open my door to test it.
```

## 5. Command tiles

```text
Add "command tiles" to my Stream Deck plugin: a key whose face comes from a command I write.

My plugin (Bun + TypeScript, Stream Deck SDK v2) is at <path>, its config file is <path, e.g. ~/.config/elgato/config.json>, and it draws each key with a function at <path> that takes the fields below and returns a 144x144 SVG. If that function cannot draw one of the fields yet, add it.

Done looks like this:
- A tile is configured in my config file's tiles section by name, as {command, every (seconds), press (optional command)}. A key shows a tile through a "tile" action whose settings name it: {"tile": "power"}. On that schedule, with a timeout, the plugin runs the command through /bin/sh and draws the last JSON line it printed.
- Commands run from the plugin's source folder (the one holding package.json, so commands like "bun examples/x.ts" work). The plugin learns that folder from a repo.txt file next to its installed binary, holding the folder's absolute path, and falls back to my home directory when the file is missing. If my installer does not write repo.txt yet, add that to it.
- The JSON is {value, sub?, icon?, accent?, tone?, gauge?, battery?, quake?, swatch?}:
  - value (string, required): the big text on the key. sub (string): one short line under it.
  - icon (string): a pictogram name (e.g. bolt, air, cloud, calendar, server), each a simple stroked drawing on a 24-unit grid; an unknown name falls back to a generic one.
  - accent (string): a #rrggbb colour for the key. tone: one of normal, active, warn, busy, idle.
  - gauge (0-1): a ring that fills. battery (0-100): a battery outline that fills, green to red. quake (magnitude, 0-10): a zig-zag seismogram whose swing grows with magnitude. swatch (array of #rrggbb): a background gradient of those colours.
  - Unknown or malformed fields are dropped, never passed through; numbers are clamped to their range. A command that prints no JSON or exits non-zero shows "no reply" on the key and logs why.
- Pressing a tile runs its press command if it has one, then re-reads it; otherwise a press just refreshes it.
- Write four example tiles that need no account, each taking its inputs as flags: the newest earthquake within N km of <lat,lon> this week (USGS GeoJSON feed), the current temperature and wind at <lat,lon> (Open-Meteo), CO2 from an AirGradient monitor's local API at <host> (skip this one if I have no AirGradient), and how many of a list of hosts answer a ping.

Prove it with unit tests of the JSON parsing (good line, junk before it, missing value, bad colours) and by running each example once.
```

## 6. Key faces that show what they are

```text
Design the key faces for my Stream Deck plugin (Bun + TypeScript, at <path>) as code: one function, face(opts), that returns a 144x144 SVG.

opts is {icon, accent, value, sub?, tone?, gauge?, art?, swatch?}: icon is a pictogram name, accent a #rrggbb category colour, value the big text, sub one short line, tone one of the tones below, gauge 0-1 for a ring, art an SVG fragment for a live drawing that replaces the icon, swatch a list of #rrggbb for a gradient background. Write the live drawings as their own small functions that return art.

Done looks like this:
- Each face has a pictogram drawn on a 24-unit grid (stroked, round caps, like Lucide), a category colour (climate blue and orange, lights amber, scenes purple, power yellow, air teal, system light blue), the value in large bold type and one short line under it.
- Tones: normal, active (filled with the accent), warn (red), busy (yellow), idle (grey).
- Live drawings where the state has a shape: a battery that fills and changes colour, a bulb whose glow grows with brightness, a seismogram whose swing grows with magnitude, a ring gauge, a garage door drawn open or shut, and a background gradient made of a scene's own colours.
- Every gradient id in a face is unique to that face, so many faces can be placed in one SVG document (for mockups) without one key's gradient bleeding into another.
- Glyphs that fonts often lack (like ☀) are not used.

Prove it with a contact sheet: render every face to PNG (resvg -w 144), tile them with ImageMagick montage, and look at the sheet yourself before saying it's done.
```

## 7. Mockups of the decks

```text
Write a script that draws a Stream Deck+ (4x2 keys, a touch strip in four sections, four knobs) and a Stream Deck XL (8x4 keys) as SVG and PNG, so I can show the layout without exposing anything real from my house.

Done looks like this:
- The keys are drawn by my plugin's own key-face function (the one that returns a 144x144 SVG per key, at <path to it>), so the mockup matches the real deck. If the plugin has no such function, write a simple one first: a rounded square, a pictogram, the value in large type and one short line under it.
- Every reading is invented: no real meeting titles, room readings, hostnames or numbers from my accounts.
- Each key face is nested into the deck drawing at its slot; any gradient or clip ids inside a face are renamed per key so one key's gradient never shows on another.
- It writes docs/stream-deck-plus.svg/.png and docs/stream-deck-xl.svg/.png (render the PNGs with resvg).

Prove it by opening both PNGs and looking at them yourself: every key readable, no two keys sharing one key's colours by mistake, nothing real on them.
```

## 8. Installing onto the decks

```text
Write the install script for my Stream Deck plugin.

My plugin is Bun + TypeScript at <path>, with its entry point at <path, e.g. src/plugin.ts>, a plugin folder holding manifest.json and icons at <path, e.g. plugin/>, and the plugin UUID <uuid, e.g. com.you.home>. Each action in manifest.json has the UUID <plugin uuid>.<action name>, so the layout's action "cool" becomes the key action <plugin uuid>.cool. Some keys are command tiles: keys whose face comes from a shell command in my config, run from the plugin's source folder.

Done looks like this:
- My config file is <path, e.g. ~/.config/elgato/config.json>. Its layouts section says which actions go where, per deck, and each slot can carry settings that say which room, scene or tile it is for: {"plus": {"page": "Home", "keys": {"0,0": {"action": "cool"}, "1,1": {"action": "scene", "settings": {"scene": "Relax"}}}, "dials": {"0,0": {"action": "temperature"}}}, "xl": {"page": "Home", "keys": {"0,0": {"action": "tile", "settings": {"tile": "power"}}, "0,1": {"action": "room", "settings": {"room": "Kitchen"}}}}}. The installer copies those settings into the key's Settings in the profile, where the plugin reads them.
- It stops Stream Deck and waits for it to exit, builds the plugin binary (bun build --compile <entry> --outfile <plugin folder>/<binary name in manifest.json>) and signs it (codesign --force -s - <binary>; macOS kills an unsigned compiled binary on launch), copies the plugin folder into ~/Library/Application Support/com.elgato.StreamDeck/Plugins/<uuid>.sdPlugin/, and writes the source folder's absolute path to repo.txt in the installed plugin folder, so command tiles run from there.
- For each deck in the layouts section (plus and/or xl), it finds that model's profiles under ~/Library/Application Support/com.elgato.StreamDeck/ProfilesV3 (model id 20GBD9901 for the Stream Deck+, 20GAT9901 or 20GAT9902 for the XL; keypad slots are "col,row", Stream Deck+ dials are Encoder slots "0,0" to "3,0"), backs each profile up, and either creates a page with the layout's page name or fills the empty slots of an existing page with that name.
- Stream Deck rewrites its profiles from memory when it quits, so it refuses to edit them while the app is still running.
- It never replaces or moves a key that is already there. This logic is a pure function with a unit test.
- It starts Stream Deck again at the end with: open -g -a "Elgato Stream Deck" --args --runinbk, and prints what it filled.
```
