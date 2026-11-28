import { test, expect } from "bun:test";
import { autoSetpoints } from "../src/matter.ts";
import { capAt, roomsFrom, stateHex } from "../src/hue.ts";
import { parseCover } from "../src/esphome.ts";
import { parseFace } from "../src/command.ts";
import { nextTarget, lightStep, wrapStep, modeKey, tempStrip, goodnightMisses, tileKey } from "../src/faces.ts";
import { fillPage } from "../scripts/layout.ts";

test("setpoint: auto moves both ends and keeps the gap", () => {
  const s = autoSetpoints(23, 2000, 2400); // heat 20.00, cool 24.00, target 23
  expect(s.heat).toBe(2100); expect(s.cool).toBe(2500); expect(s.coolFirst).toBe(true);
  expect(autoSetpoints(19, 2000, 2400).coolFirst).toBe(false);
});
test("setpoint: dial steps half a degree and clamps", () => {
  expect(nextTarget(22, 1)).toBe(22.5); expect(nextTarget(31.5, 5)).toBe(32); expect(nextTarget(10.5, -9)).toBe(10);
});
test("hue: the cap is the latest band that has started, wrapping past midnight", () => {
  const bands = [{ start: "07:00", maxPct: 80 }, { start: "22:00", maxPct: 15 }];
  expect(capAt(bands, 6 * 60)).toBe(15); expect(capAt(bands, 12 * 60)).toBe(80); expect(capAt(bands, 23 * 60)).toBe(15); expect(capAt([], 0)).toBe(100);
});
test("hue: light dial stays under the cap", () => {
  expect(lightStep(55, 3, 60)).toBe(60); expect(lightStep(10, -5, 60)).toBe(0);
});
test("hue: rooms average only the lights that are on", () => {
  const rooms = roomsFrom({ "1": { type: "Room", name: "Den", lights: ["a", "b"], state: { any_on: true } } }, { a: { state: { on: true, bri: 254 } }, b: { state: { on: false, bri: 10 } } });
  expect(rooms[0]).toEqual({ id: "1", name: "Den", anyOn: true, pct: 100 });
  expect(stateHex({ on: false })).toBe("#000000");
  expect(stateHex({ ct: 153 })).toMatch(/^#[0-9a-f]{6}$/);
});
test("hue: scene browsing only moves an index", () => {
  expect(wrapStep(0, -1, 17)).toBe(16); expect(wrapStep(16, 1, 17)).toBe(0); expect(wrapStep(3, 2, 0)).toBe(0);
});
test("cover: reads closed, open, moving and stopped, and refuses the unknown", () => {
  expect(parseCover({ state: "CLOSED", current_operation: "IDLE", position: 0 }).state).toBe("closed");
  expect(parseCover({ state: "OPEN", current_operation: "CLOSING", position: 0.6 }).state).toBe("closing");
  expect(parseCover({ state: "OPEN", current_operation: "IDLE", position: 0.4 }).state).toBe("stopped");
  expect(() => parseCover({ state: "WEIRD" })).toThrow();
});
test("command: reads the last JSON line and drops what it does not know", () => {
  const f = parseFace("warming up\n{\"value\":\"6.8 kW\",\"icon\":\"bolt\",\"tone\":\"loud\",\"accent\":\"red\",\"gauge\":4}");
  expect(f).toEqual({ value: "6.8 kW", icon: "bolt", gauge: 1 });
  expect(() => parseFace("no json here")).toThrow();
  expect(() => parseFace("{\"sub\":\"x\"}")).toThrow();
  expect(tileKey("power", f)).toContain("6.8 kW");
});
test("faces: a mode key fills only when every thermostat is in that mode", () => {
  const rooms = [{ key: "a", label: "A", mode: "cool" as const, target: 22 }, { key: "b", label: "B", mode: "heat" as const, target: 20 }];
  expect(modeKey("cool", rooms)).toContain("1 of 2");
  rooms[1]!.mode = "cool";
  expect(modeKey("cool", rooms)).toContain("22.0° · 20.0°");
  expect(tempStrip("all", rooms, false).value).toBe("No reply");
});
test("faces: goodnight names what did not end in the night state", () => {
  expect(goodnightMisses({ thermostats: [{ label: "A", mode: "heat", target: 18 }], wantMode: "heat", wantTarget: 18, rooms: [{ name: "Hall", anyOn: true, pct: 5 }], keepOn: "Hall", lightsOff: true, garage: "closed", wantGarageClosed: true })).toEqual([]);
  expect(goodnightMisses({ thermostats: [{ label: "A", mode: "cool", target: 18 }], wantMode: "heat", rooms: [{ name: "Den", anyOn: true, pct: 40 }], lightsOff: true, garage: "open", wantGarageClosed: true })).toEqual(["A", "Den", "Garage"]);
});
test("layout: the installer fills empty slots and never replaces a key", () => {
  const page = { Name: "Home", Icon: "", Controllers: [{ Type: "Keypad" as const, Actions: { "0,0": { UUID: "someone.elses.key" } as any } }] };
  const added = fillPage(page, { page: "Home", keys: { "0,0": { action: "cool" }, "1,0": { action: "heat" } }, dials: { "0,0": { action: "temperature" } } }, () => "id");
  expect(added).toEqual(["key 1,0", "dial 0,0"]);
  expect(page.Controllers[0]!.Actions["0,0"].UUID).toBe("someone.elses.key");
});

test("command: numbers are clamped and NaN is dropped", () => {
  const f = parseFace('{"value":"x","gauge":-1,"battery":250,"quake":-3}');
  expect(f).toEqual({ value: "x", gauge: 0, battery: 100, quake: 0 });
  expect(parseFace('{"value":"x","battery":"NaN"}').battery).toBeUndefined();
});
test("cover: null and non-objects are refused plainly", () => {
  expect(() => parseCover(null)).toThrow("unrecognised");
});
test("faces: goodnight is never all set when the devices could not be read", () => {
  expect(goodnightMisses({ thermostats: [], wantMode: "heat", rooms: [], lightsOff: true })).toEqual(["Thermostats", "Lights"]);
  expect(goodnightMisses({ thermostats: [], rooms: [{ name: "hallway", anyOn: true, pct: 5 }], keepOn: "Hallway", lightsOff: true, failed: ["Command"] })).toEqual(["Command"]);
});
test("hue: colour conversion survives bad states", () => {
  expect(stateHex({ xy: [0.3, 0] })).toMatch(/^#[0-9a-f]{6}$/);
  expect(stateHex({ ct: 0 })).toMatch(/^#[0-9a-f]{6}$/);
});

test("faces: an offline thermostat is a goodnight miss even when the others are right", () => {
  expect(goodnightMisses({ thermostats: [{ label: "Up", mode: "heat", target: 18 }, { label: "Down" }], wantMode: "heat", wantTarget: 18, rooms: [] })).toEqual(["Down"]);
  // A thermostat that dropped after connecting still has cached night values; offline must still count as a miss.
  expect(goodnightMisses({ thermostats: [{ label: "Up", mode: "heat", target: 18, online: true }, { label: "Down", mode: "heat", target: 18, online: false }], wantMode: "heat", wantTarget: 18, rooms: [] })).toEqual(["Down"]);
});
