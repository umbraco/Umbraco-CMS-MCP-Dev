/**
 * Gives every block nested inside a new block's property values a fresh key.
 *
 * A new block's values can hold block values of their own (a BlockList/BlockGrid inside a block,
 * a RichText property with blocks). When a caller copies a block by passing a nested value
 * exactly as it was read, those nested keys are the original block's keys. Stored as-is, the
 * copy and the original share them, and tools that target a block by key can no longer tell the
 * two apart (#787).
 *
 * The backoffice regenerates every nested key when it pastes a block; this does the same. Within
 * each block container it maps every `contentData` and `settingsData` key to a new one and
 * rewrites everything that points at them: the layout (`contentKey`, `settingsKey`, BlockGrid
 * `areas[].items[]`), the `expose` list, and a RichText value's `data-content-key` markup
 * attributes. It then recurses into each entry's own values, so blocks at any depth get new keys.
 * Each layout entry's own `key` (Umbraco 19+, a placement identity) is renewed too.
 *
 * Left alone, because they aren't block identities:
 * - BlockGrid area keys (`areas[].key`): they name an area the data type configures.
 * - A Library block's `contentKey`: it is the Element's id, which a reference must keep.
 *
 * Adapted from Umbraco-CMS-MCP-Editor's block-key-regeneration helper. Pure: nothing in here
 * calls the Management API, and the input value is not mutated.
 */

import { v4 as uuidv4 } from "uuid";

/** Guards against pathological (or cyclic-looking) nesting. Real content is nowhere near this deep. */
const MAX_DEPTH = 32;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isBlockContainer(value: unknown): value is JsonRecord & { contentData: unknown[] } {
  return isRecord(value) && Array.isArray(value.contentData);
}

function isRteValue(value: unknown): value is JsonRecord & { markup: string; blocks: JsonRecord & { contentData: unknown[] } } {
  return isRecord(value) && typeof value.markup === "string" && isBlockContainer(value.blocks);
}

export interface FreshNestedBlockKeysResult {
  /** A copy of the value with every nested block key renewed (the input itself when it holds no blocks). */
  value: unknown;
  /** How many contentData/settingsData keys were renewed, at any depth. */
  renewedCount: number;
}

/**
 * Returns a copy of a block property value in which every block (at any depth) has a fresh key.
 * A value that holds no blocks is returned unchanged.
 */
export function withFreshNestedBlockKeys(value: unknown): FreshNestedBlockKeysResult {
  const counter = { renewed: 0 };
  const renewed = renew(value, 0, counter);
  return { value: renewed, renewedCount: counter.renewed };
}

function renew(value: unknown, depth: number, counter: { renewed: number }): unknown {
  if (depth > MAX_DEPTH) {
    return value;
  }
  if (isRteValue(value)) {
    const keyMap = new Map<string, string>();
    const blocks = renewContainer(value.blocks, keyMap, depth, counter);
    return { ...value, markup: rewriteMarkupKeys(value.markup, keyMap), blocks };
  }
  if (isBlockContainer(value)) {
    return renewContainer(value, new Map(), depth, counter);
  }
  return value;
}

function renewContainer(
  container: JsonRecord & { contentData: unknown[] },
  keyMap: Map<string, string>,
  depth: number,
  counter: { renewed: number }
): JsonRecord {
  const dataLists = ["contentData", "settingsData"] as const;
  for (const list of dataLists) {
    const entries = container[list];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (isRecord(entry) && typeof entry.key === "string" && !keyMap.has(entry.key)) {
        keyMap.set(entry.key, uuidv4());
        counter.renewed++;
      }
    }
  }

  const mapKey = (key: unknown): unknown => (typeof key === "string" ? keyMap.get(key) ?? key : key);

  const result: JsonRecord = { ...container };
  for (const list of dataLists) {
    const entries = container[list];
    if (!Array.isArray(entries)) continue;
    result[list] = entries.map(entry => {
      if (!isRecord(entry)) return entry;
      const renewedEntry: JsonRecord = { ...entry, key: mapKey(entry.key) };
      if (Array.isArray(entry.values)) {
        renewedEntry.values = entry.values.map(v =>
          isRecord(v) ? { ...v, value: renew(v.value, depth + 1, counter) } : v
        );
      }
      return renewedEntry;
    });
  }

  if (Array.isArray(container.expose)) {
    result.expose = container.expose.map(e => (isRecord(e) ? { ...e, contentKey: mapKey(e.contentKey) } : e));
  }

  if (isRecord(container.layout)) {
    const layout: JsonRecord = {};
    for (const [editorAlias, entries] of Object.entries(container.layout)) {
      layout[editorAlias] = Array.isArray(entries) ? entries.map(e => renewLayoutEntry(e, mapKey)) : entries;
    }
    result.layout = layout;
  }

  return result;
}

function renewLayoutEntry(entry: unknown, mapKey: (key: unknown) => unknown): unknown {
  if (!isRecord(entry)) return entry;
  // A Library block's contentKey is the Element id; it has no local contentData, so mapKey leaves it as is.
  const renewed: JsonRecord = { ...entry, contentKey: mapKey(entry.contentKey) };
  if ("settingsKey" in entry) renewed.settingsKey = mapKey(entry.settingsKey);
  if (typeof entry.key === "string") renewed.key = uuidv4();
  if (Array.isArray(entry.areas)) {
    // Area keys name configured areas: keep them, renew only the items placed in them.
    renewed.areas = entry.areas.map(area =>
      isRecord(area) && Array.isArray(area.items)
        ? { ...area, items: area.items.map(item => renewLayoutEntry(item, mapKey)) }
        : area
    );
  }
  return renewed;
}

function rewriteMarkupKeys(markup: string, keyMap: ReadonlyMap<string, string>): string {
  return markup.replace(/(data-content-key\s*=\s*["'])([^"']+)(["'])/gi, (match, open: string, key: string, close: string) => {
    const next = keyMap.get(key);
    return next ? `${open}${next}${close}` : match;
  });
}
