// A garage door (or any cover) on an ESPHome device, through ESPHome's web_server REST API.
// GET /cover/<id> -> { state: "OPEN"|"CLOSED", current_operation: "IDLE"|"OPENING"|"CLOSING", position: 0..1 }
// POST /cover/<id>/open or /close moves it. Works with ratgdo and most ESPHome cover configs.

export type DoorState = "open" | "closed" | "opening" | "closing" | "stopped";

export function parseCover(json: unknown): { state: DoorState; position: number } {
  if (!json || typeof json !== "object") throw new Error("unrecognised cover state: " + JSON.stringify(json));
  const j = json as { state?: string; current_operation?: string; position?: number };
  const op = String(j.current_operation ?? "IDLE").toUpperCase();
  const st = String(j.state ?? "").toUpperCase();
  const position = typeof j.position === "number" ? j.position : st === "CLOSED" ? 0 : 1;
  if (op === "OPENING") return { state: "opening", position };
  if (op === "CLOSING") return { state: "closing", position };
  if (st === "CLOSED") return { state: "closed", position };
  if (st === "OPEN") return { state: position > 0 && position < 1 ? "stopped" : "open", position };
  throw new Error("unrecognised cover state: " + JSON.stringify(json));
}

export class Cover {
  constructor(private host: string, private entity = "door") {}
  private url(suffix = "") { return "http://" + this.host + "/cover/" + this.entity + suffix; }
  async read() {
    const r = await fetch(this.url(), { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error("cover returned " + r.status);
    return parseCover(await r.json());
  }
  /** Send open or close, then wait up to 6 s for the door to report moving or done. */
  async move(dir: "open" | "close") {
    const r = await fetch(this.url("/" + dir), { method: "POST", signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error("cover refused " + dir + ": " + r.status);
    const want: DoorState[] = dir === "open" ? ["open", "opening"] : ["closed", "closing"];
    let last: { state: DoorState; position: number } | undefined;
    for (let i = 0; i < 12; i++) {
      last = await this.read().catch(() => last); // one dropped read while the door moves is not a failure
      if (last && want.includes(last.state)) return last;
      await Bun.sleep(500);
    }
    throw new Error("door still reports " + (last?.state ?? "nothing") + " after " + dir);
  }
}
