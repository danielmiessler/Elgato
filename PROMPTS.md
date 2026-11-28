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
- Apple Home has no API. Driving thermostats through Shortcuts.app is fragile (Home actions take fixed values, the accessory picker opens in a separate window automation can't see, and Shortcuts won't run while the Mac is locked). Use Matter multi-admin instead (prompt 2).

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
- Nothing ever opens the door except an explicit call to move("open"), which my Stream Deck only makes on a press of the garage key.

Prove it with a unit test of the parser over each state, and one real read. Don't open my door to test it.
```

## 5. Command tiles

```text
Add "command tiles" to my Stream Deck plugin: a key whose face comes from a command I write.

Done looks like this:
- A tile is configured as {command, every (seconds), press (optional command)}. The plugin runs the command through /bin/sh from the repo directory on that schedule, with a timeout, and draws the last JSON line it printed.
- The JSON is {value, sub?, icon?, accent?, tone?, gauge?, battery?, quake?, swatch?}. Only value is required; unknown or malformed fields are dropped, never passed through; a command that prints no JSON or exits non-zero shows "no reply" on the key and logs why.
- Pressing a tile runs its press command if it has one, then re-reads it; otherwise a press just refreshes it.
- Write four example tiles that need no account: the newest earthquake within N km this week (USGS GeoJSON feed), the current temperature and wind (Open-Meteo), CO2 from an AirGradient monitor's local API, and how many of a list of hosts answer a ping.

Prove it with unit tests of the JSON parsing (good line, junk before it, missing value, bad colours) and by running each example once.
```

## 6. Key faces that show what they are

```text
Design the key faces for my Stream Deck plugin as code: one function that returns a 144x144 SVG.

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
Write a script that draws a Stream Deck+ (4x2 keys, a touch strip in four sections, four knobs) and a Stream Deck XL (8x4 keys) as SVG and PNG, using my plugin's own key-face functions, from invented readings only, so I can show the layout without exposing anything real from my house.
```

## 8. Installing onto the decks

```text
Write the install script for my Stream Deck plugin.

Done looks like this:
- It stops Stream Deck and waits for it to exit, builds and signs the plugin binary, copies the plugin folder into ~/Library/Application Support/com.elgato.StreamDeck/Plugins/<uuid>.sdPlugin/, and records the repo path for tile commands.
- For each deck in my config (plus and/or xl), it finds the profiles for that model, backs each one up, and either creates a page with my layout's name or fills the empty slots of an existing page with that name.
- It never replaces or moves a key that is already there. This logic is a pure function with a unit test.
- It starts Stream Deck again at the end and prints what it filled.
```
