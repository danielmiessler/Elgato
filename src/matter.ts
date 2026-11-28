// Matter controller for your thermostats. It joins each thermostat as an extra Matter admin
// (whatever app you already use, Apple Home, Google Home or the vendor's, stays an admin too),
// then reads and writes it directly on your network. No cloud, and it keeps working when the
// computer's screen is locked.
// The fabric's keys live in the storage directory; treat that directory as a secret.
import { Environment, StorageService, Logger, LogLevel } from "@matter/main";
import { GeneralCommissioning, Thermostat } from "@matter/main/clusters";
import { ManualPairingCodeCodec, NodeId } from "@matter/main/types";
import { CommissioningController, type NodeCommissioningOptions } from "@project-chip/matter.js";
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";

export type Mode = "off" | "heat" | "cool" | "auto";
export type Reading = { key: string; label: string; mode?: Mode; current?: number; heat?: number; cool?: number; target?: number; online: boolean };

export type RoomMap = Record<string, { key: string; label: string }>;
const SYSTEM_MODE: Record<Mode, number> = { off: 0, auto: 1, cool: 3, heat: 4 };
const MODE_OF: Record<number, Mode> = { 0: "off", 1: "auto", 3: "cool", 4: "heat" };
const c = (v: number | null | undefined) => (v === null || v === undefined ? undefined : v / 100);



/** Auto mode keeps a heat and a cool setpoint; moving the target moves both and keeps their gap. */
export function autoSetpoints(target: number, heat: number, cool: number): { heat: number; cool: number; coolFirst: boolean } {
  const half = Math.round((cool - heat) / 2);
  const t = Math.round(target * 100);
  // Raise the far end first so the two never cross the thermostat's minimum gap.
  return { heat: t - half, cool: t + half, coolFirst: t - half > heat };
}

export class Climate {
  private controller!: CommissioningController;
  private readonly rooms_: string;
  constructor(private readonly dir: string) { this.rooms_ = dir + "/rooms.json"; }
  private loadRooms(): RoomMap { return existsSync(this.rooms_) ? JSON.parse(readFileSync(this.rooms_, "utf8")) : {}; }
  private clients = new Map<string, any>(); // room key -> Thermostat cluster client
  private watched = new Set<string>();
  private online = new Map<string, boolean>();
  onChange: () => void = () => {};

  async start() {
    mkdirSync(this.dir + "/fabric", { recursive: true, mode: 0o700 });
    chmodSync(this.dir, 0o700);
    chmodSync(this.dir + "/fabric", 0o700);
    Logger.level = (process.env.ELGATO_DEBUG ? LogLevel.DEBUG : LogLevel.NOTICE) as any;
    const environment = Environment.default;
    environment.vars.set("storage.path", this.dir + "/fabric");
    environment.get(StorageService); // opens the storage at that path
    this.controller = new CommissioningController({
      environment: { environment, id: "elgato-home" },
      autoConnect: false,
      adminFabricLabel: "Elgato Home",
    });
    try { await this.controller.start(); }
    catch (e) {
      if (/lock/i.test(String(e))) throw new Error("The Matter storage is in use by another process. Only one process can use it at a time: quit Stream Deck before using the CLI, or quit the CLI before starting Stream Deck.");
      throw e;
    }
  }

  rooms(): { nodeId: string; key: string; label: string }[] {
    const map = this.loadRooms();
    return this.controller.getCommissionedNodes().map((n) => ({ nodeId: String(n), ...(map[String(n)] ?? { key: String(n), label: String(n) }) }));
  }

  /** Join a thermostat with the 11-digit setup code your current app shows when you turn on pairing mode for it. */
  async pair(code: string, key: string, label: string): Promise<string> {
    const decoded = ManualPairingCodeCodec.decode(code.replace(/\D/g, ""));
    const options: NodeCommissioningOptions = {
      commissioning: { regulatoryLocation: GeneralCommissioning.RegulatoryLocationType.IndoorOutdoor, regulatoryCountryCode: "XX" },
      discovery: { identifierData: { shortDiscriminator: decoded.shortDiscriminator }, discoveryCapabilities: { ble: false } },
      passcode: decoded.passcode,
    };
    const nodeId = String(await this.controller.commissionNode(options));
    const map = this.loadRooms();
    map[nodeId] = { key, label };
    writeFileSync(this.rooms_, JSON.stringify(map, null, 2) + "\n", { mode: 0o600 });
    return nodeId;
  }

  /** Connect to every joined thermostat that is not connected yet and keep a live subscription to each.
   *  Safe to call again: a thermostat that was offline is picked up on a later call. */
  async connect(timeoutMs = 30_000) {
    await Promise.all(this.rooms().map(async (room) => {
      if (this.clients.has(room.key)) return;
      try {
        const node = await this.controller.getNode(NodeId(BigInt(room.nodeId)));
        if (!this.watched.has(room.key)) {
          this.watched.add(room.key);
          node.events.attributeChanged.on(() => this.onChange());
          node.events.stateChanged.on((s: number) => { this.online.set(room.key, s === 0); this.onChange(); });
        }
        if (!node.isConnected) node.connect();
        const ready = node.initialized ? Promise.resolve() : node.events.initialized;
        const ok = await Promise.race([Promise.resolve(ready).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), timeoutMs))]);
        if (!ok) { this.online.set(room.key, false); return; }
        const client = findThermostat(node.getDevices());
        if (!client) throw new Error("no Thermostat cluster on " + room.label);
        this.clients.set(room.key, client);
        this.online.set(room.key, true);
      } catch { this.online.set(room.key, false); }
    }));
  }

  /** True when a joined thermostat has no live connection yet. */
  missing(): boolean { return this.rooms().some((r) => !this.clients.has(r.key)); }

  async read(): Promise<Reading[]> {
    return Promise.all(this.rooms().map(async (room) => {
      const t = this.clients.get(room.key);
      if (!t) return { key: room.key, label: room.label, online: false };
      try {
      const [mode, current, heat, cool] = await Promise.all([
        t.getSystemModeAttribute(), t.getLocalTemperatureAttribute(),
        t.getOccupiedHeatingSetpointAttribute().catch(() => undefined), t.getOccupiedCoolingSetpointAttribute().catch(() => undefined),
      ]);
      const m = MODE_OF[mode as number];
      const r: Reading = { key: room.key, label: room.label, mode: m, current: c(current), heat: c(heat), cool: c(cool), online: this.online.get(room.key) !== false };
      r.target = m === "heat" ? r.heat : m === "cool" ? r.cool : m === "auto" && r.heat !== undefined && r.cool !== undefined ? (r.heat + r.cool) / 2 : r.cool ?? r.heat;
      return r;
      } catch { return { key: room.key, label: room.label, online: false }; }
    }));
  }

  async setMode(key: string, mode: Mode) {
    if (!(mode in SYSTEM_MODE)) throw new Error("mode must be off, heat, cool or auto");
    await this.client(key).setSystemModeAttribute(SYSTEM_MODE[mode]);
  }

  /** Move the setpoint of the active mode. In auto, both ends move together and keep their gap. */
  async setTarget(key: string, target: number) {
    if (!Number.isFinite(target) || target < 5 || target > 35) throw new Error("target must be a temperature between 5 and 35 °C");
    const t = this.client(key);
    const mode = MODE_OF[(await t.getSystemModeAttribute()) as number];
    const v = Math.round(target * 100);
    if (mode === "heat") await t.setOccupiedHeatingSetpointAttribute(v);
    else if (mode === "cool") await t.setOccupiedCoolingSetpointAttribute(v);
    else if (mode === "auto") {
      const [heat, cool] = await Promise.all([t.getOccupiedHeatingSetpointAttribute(), t.getOccupiedCoolingSetpointAttribute()]);
      const s = autoSetpoints(target, heat, cool);
      if (s.coolFirst) { await t.setOccupiedCoolingSetpointAttribute(s.cool); await t.setOccupiedHeatingSetpointAttribute(s.heat); }
      else { await t.setOccupiedHeatingSetpointAttribute(s.heat); await t.setOccupiedCoolingSetpointAttribute(s.cool); }
    } else throw new Error(key + " is off");
  }

  private client(key: string) {
    const t = this.clients.get(key);
    if (!t) throw new Error("thermostat " + key + " is not connected");
    return t;
  }

  async close() { await this.controller.close(); }
}

function findThermostat(devices: any[]): any {
  for (const d of devices) {
    const t = d.getClusterClient(Thermostat.Complete);
    if (t) return t;
    const child = findThermostat(d.getChildEndpoints?.() ?? []);
    if (child) return child;
  }
  return undefined;
}
