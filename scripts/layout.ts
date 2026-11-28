// Placing actions on a Stream Deck profile page. Pure, so it is tested: it only fills empty
// slots and never moves or replaces a key you already set up.
import type { DeckLayout, Slot } from "../src/config.ts";

export const PLUGIN_UUID = "com.danielmiessler.elgato";
export const MODELS = { plus: ["20GBD9901"], xl: ["20GAT9901", "20GAT9902"] };

export type Page = { Name: string; Icon: string; Controllers: { Type: "Keypad" | "Encoder"; Actions: Record<string, any> }[] };

export function action(slot: Slot, id: string) {
  return {
    ActionID: id, LinkedTitle: true, Name: slot.action, Plugin: { Name: "Elgato Home", UUID: PLUGIN_UUID, Version: "1.0.0.0" },
    Resources: null, Settings: slot.settings ?? {}, State: 0, States: [{}], UUID: PLUGIN_UUID + "." + slot.action,
  };
}

/** Fills the empty slots of a page from a layout and returns the slots it filled. */
export function fillPage(page: Page, layout: DeckLayout, newId: () => string): string[] {
  const ctl = (type: "Keypad" | "Encoder") => {
    let c = page.Controllers.find((x) => x.Type === type);
    if (!c) { c = { Type: type, Actions: {} }; page.Controllers.push(c); }
    c.Actions ??= {};
    return c.Actions;
  };
  const added: string[] = [];
  for (const [slot, s] of Object.entries(layout.keys ?? {})) { const a = ctl("Keypad"); if (!a[slot]) { a[slot] = action(s, newId()); added.push("key " + slot); } }
  for (const [slot, s] of Object.entries(layout.dials ?? {})) { const a = ctl("Encoder"); if (!a[slot]) { a[slot] = action(s, newId()); added.push("dial " + slot); } }
  return added;
}
