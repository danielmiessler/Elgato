# Elgato

Turn a Stream Deck+ and a Stream Deck XL into a live control panel for your house.

![A Stream Deck+ with climate keys, Goodnight, garage, a scene and All off, and four dials](docs/stream-deck-plus.png)

Most Stream Deck home setups are buttons that fire and forget. You press "Cool", something happens somewhere, and the key looks the same before and after. This plugin draws every key from the device's real state: the mode keys light up for the mode your thermostats are actually in, a room's bulb glows as bright as the room is, a scene key is painted in that scene's colours, and a garage key turns red while the door is open. The dials change the temperature, the brightness and the scene, and their touch strips say what you are about to set before it is sent.

![A Stream Deck XL with live tiles, room lights, scenes, climate and status keys](docs/stream-deck-xl.png)

The values in these pictures are invented. `bun run mockups` redraws them from the same code the plugin uses.

## What it talks to

| Device | How | Notes |
|---|---|---|
| Thermostats | Matter, directly, as an extra admin | Any Matter thermostat. Your current app keeps working. No cloud, and it keeps working when the screen is locked. |
| Hue lights and scenes | The bridge's local API | Rooms, brightness, scenes with their colours, and an optional brightness cap by time of day. |
| Garage door | ESPHome's web API | Works with ratgdo and most ESPHome cover configs. |
| Anything else | A command you write | It prints one line of JSON and the key draws it: power, air, weather, quakes, calendars, printers, whatever you can script. |

## Requirements

- macOS with the Stream Deck app (6.4 or newer) and a Stream Deck+ and/or XL.
- [Bun](https://bun.sh), and Xcode's command line tools for `codesign` (`xcode-select --install`).
- For thermostats: Matter thermostats already set up in some app (Apple Home, Google Home, the vendor's), on the same network as this Mac.
- For lights: a Philips Hue bridge and an application key ([how to make one](https://developers.meethue.com/develop/get-started-2/)).
- For the garage: an ESPHome device exposing the door as a cover, with `web_server:` enabled.

## Install

```bash
git clone https://github.com/danielmiessler/Elgato && cd Elgato
bun install
mkdir -p -m 700 ~/.config/elgato
cp -n config.example.json ~/.config/elgato/config.json   # -n keeps a config you already have
chmod 600 ~/.config/elgato/config.json                    # it holds your Hue key
# edit it: your bridge, key, rooms, garage host, tiles and layouts.
# Delete the sections for devices you don't have (no garage? remove "garage" and closeGarage).

# Join each thermostat. In your current app, turn on pairing mode for it to get an 11-digit code.
bun src/cli.ts pair living "Living Room"   # asks for the setup code
bun src/cli.ts status

bun run setup     # builds the plugin, installs it, adds a "Home" page to each deck you listed
```

`bun run setup` stops Stream Deck while it edits your profiles, backs every profile up to `.profile-backup/`, adds the page named in your layout to every profile for that deck model (or fills the empty keys of a page with that name), and leaves keys you already set up where they are. Then it starts Stream Deck again.

There is no settings panel inside the Stream Deck app: a key's room, scene or tile comes from your config file through `bun run setup`. To change one, edit the config and run setup again.

The CLI and the plugin share the Matter controller, which holds a lock while it runs, so quit Stream Deck before using `pair`, `status`, `mode` or `temp`.

## Configuration

Everything about your house lives in `~/.config/elgato/config.json` (or the path in `ELGATO_CONFIG`); the code holds none of it. `config.example.json` shows every field.

| Field | What it does |
|---|---|
| `hue.bridge`, `hue.key` | Your bridge's address and application key. |
| `hue.bands` | Optional brightness caps by time of day, e.g. `{ "start": "22:00", "maxPct": 15 }`. The lights dial stops at the cap and a room switched on comes up at it. |
| `hue.exclude` | Rooms the cap and whole-house scenes leave alone (a studio, say). |
| `hue.lightRooms` | The rooms the lights dial cycles through. |
| `garage.host`, `garage.entity` | The ESPHome device and its cover id. |
| `goodnight` | What the Goodnight key does: thermostat mode and target, lights off, one night scene, close the garage, and any commands. |
| `tiles` | Named command tiles: `command`, how often to run it (`every`, seconds), and an optional `press` command. |
| `houseDial` | Which tiles the House dial pages through. |
| `decks.plus`, `decks.xl` | The page name and what goes in each key (`"col,row"`) and dial. |

### Actions

Keys: `cool`, `heat`, `auto`, `off`, `goodnight`, `garage`, `room` (settings: `room`), `alloff`, `scene` (settings: `scene`), `tile` (settings: `tile`).
Dials (Stream Deck+): `temperature`, `lights`, `scenes`, `house`.

### Command tiles

A tile runs your command from this checkout and draws the last line of JSON it prints:

```json
{ "value": "6.8 kW", "sub": "house now", "icon": "bolt", "accent": "#FFD60A", "tone": "normal" }
```

Only `value` is required. `tone` is `normal`, `active`, `warn`, `busy` or `idle`. `gauge` (0 to 1) draws a ring, `battery` (0 to 100) draws a battery, `quake` (a magnitude) draws a seismogram, and `swatch` (a list of colours) paints the key. Icons: `bolt`, `wind`, `cloud`, `bulb`, `poweroff`, `sparkle`, `moon`, `night`, `wave`, `gps`, `server`, `spark`, `calendar`, `pulse`, `vacuum`, `garage`, `mic`, `snow`, `flame`, `auto`, `thermo`, `house`, `play`, `fast`, `delta`, `compass`, `eye`, `status`, `lock`.

`examples/` has working tiles for nearby earthquakes (USGS), the weather (Open-Meteo), an AirGradient monitor and pinging your machines. `bun src/cli.ts tile <name>` shows what a tile would draw.

## Build it with your own agent

[PROMPTS.md](PROMPTS.md) has self-contained prompts for each piece: the whole thing, the Matter thermostats, Hue, the garage, command tiles, the key faces and the profile installer. Hand one to Claude Code, Codex or any coding agent and it can build that piece for your house from nothing, or adapt this code to devices we never had.

## What goes over the network

The plugin talks only to devices on your network: your thermostats over Matter, your Hue bridge, your ESPHome device, and whatever your tile commands call. The example tiles call the USGS earthquake feed and Open-Meteo. Nothing is sent anywhere else, and there is no telemetry.

## Security notes

- `~/.config/elgato/matter/` holds the Matter fabric's keys. Anyone with that directory can control your thermostats, so keep it private (the plugin sets it to 0700).
- Your Hue application key is in your config file. Keep that file private too.
- Tile commands run with your user's permissions. Only put commands you trust in your config.
- The plugin never unlocks anything, and the garage only opens from a press of the garage key.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Development

```bash
bun test ./test      # unit tests for the dial maths, parsers, faces and installer
bun run build        # compiles the plugin and the CLI into dist/
bun run mockups      # redraws docs/ from invented readings
```

The plugin log is `~/Library/Logs/elgato-home.log`.

## License

MIT. Stream Deck and Elgato are trademarks of Corsair; this project is not affiliated with them.
