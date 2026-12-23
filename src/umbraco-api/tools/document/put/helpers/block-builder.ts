/**
 * Pure helper functions for building and removing blocks in BlockList, BlockGrid, and RichText
 * property values. Used by create-document-block and delete-document-block.
 *
 * Ported from Umbraco-CMS-MCP-Editor's block-builder (buildBlockEntry, insertAtPosition,
 * removeBlockFromContainer, isBlockListOrGridValue, isRteWithBlocks), adapted to this repo's
 * DiscoveredBlockArrays shape. Nothing in here calls the Management API.
 */

import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import {
  discoverAllBlockArrays,
  isBlockStructure,
  isRichTextValue,
  type BlockDataItem,
  type BlockExposeItem,
  type BlockLayout,
  type BlockStructureValue,
  type DiscoveredBlockArrays,
  type RichTextBlockValue
} from "./block-discovery.js";

export type BlockEditorKind = "BlockList" | "BlockGrid" | "RichText";

/**
 * Property editor alias per block editor kind. This is also the key used in the value's `layout` object.
 */
export const BLOCK_EDITOR_ALIASES: Record<BlockEditorKind, string> = {
  BlockList: "Umbraco.BlockList",
  BlockGrid: "Umbraco.BlockGrid",
  RichText: "Umbraco.RichText",
};

export const DEFAULT_GRID_COLUMN_SPAN = 12;
export const DEFAULT_GRID_ROW_SPAN = 1;

export type BlockPlacement =
  | { position: "append" | "prepend"; contentKey?: string | null }
  | { position: "before" | "after"; contentKey: string };

export interface BlockPropertyValueInput {
  alias: string;
  value?: unknown;
  culture?: string | null;
  segment?: string | null;
}

/**
 * A block editor property value. For a RichText value `markup` is the editor markup (guaranteed
 * to be a string once normalised by normaliseRichTextBlockValue); BlockList/BlockGrid values
 * don't carry it.
 */
export interface BlockEditorValue {
  markup?: string;
  [field: string]: unknown;
}

/**
 * A BlockGrid area as configured on a block type in the data type configuration.
 */
export interface BlockGridAreaConfiguration {
  key: string;
  alias?: string;
  columnSpan?: number;
  rowSpan?: number;
  minAllowed?: number | null;
  maxAllowed?: number | null;
  specifiedAllowance?: Array<{
    elementTypeKey?: string | null;
    groupKey?: string | null;
    minAllowed?: number | null;
    maxAllowed?: number | null;
  }>;
}

/**
 * A block type as configured in a BlockList/BlockGrid/RichText data type's `blocks` configuration value.
 */
export interface BlockTypeConfiguration {
  contentElementTypeKey: string;
  settingsElementTypeKey?: string | null;
  label?: string;
  groupKey?: string | null;
  allowAtRoot?: boolean;
  allowInAreas?: boolean;
  displayInline?: boolean;
  /** BlockGrid: the column spans this block type may take. */
  columnSpanOptions?: Array<{ columnSpan: number }>;
  /** BlockGrid: the smallest and largest row span this block type may take (backoffice default 1). */
  rowMinSpan?: number | null;
  rowMaxSpan?: number | null;
  areas?: BlockGridAreaConfiguration[];
}

/**
 * A block layout item. BlockList/RichText layout items only use key/contentKey/settingsKey/isExternalContent;
 * BlockGrid items add columnSpan/rowSpan/areas.
 *
 * Since Umbraco 19 a layout item has its own `key`, and `contentKey` can point either at a local
 * contentData entry or — when `isExternalContent` is true — at an Element in the Library
 * (reusable content). External blocks have no contentData or expose entries in the block value;
 * their settings stay local.
 */
export interface BlockLayoutItem {
  key?: string;
  contentKey: string;
  settingsKey?: string | null;
  isExternalContent?: boolean;
  columnSpan?: number;
  rowSpan?: number;
  areas?: Array<{ key: string; items: BlockLayoutItem[] }>;
  [extra: string]: unknown;
}

/**
 * Where a layout item lives: the array that holds it, its index, and (for BlockGrid area items)
 * the parent layout item and area key.
 */
export interface LayoutLocation {
  items: BlockLayoutItem[];
  index: number;
  entry: BlockLayoutItem;
  parent?: BlockLayoutItem;
  areaKey?: string;
}

/**
 * Maps a property editor alias to the block editor kind, or null if it isn't a block editor.
 */
export function getBlockEditorKind(editorAlias: string | null | undefined): BlockEditorKind | null {
  switch (editorAlias) {
    case BLOCK_EDITOR_ALIASES.BlockList:
      return "BlockList";
    case BLOCK_EDITOR_ALIASES.BlockGrid:
      return "BlockGrid";
    case BLOCK_EDITOR_ALIASES.RichText:
      return "RichText";
    default:
      return null;
  }
}

/**
 * True for a BlockList/BlockGrid value (contentData/settingsData arrays at the top level).
 */
export function isBlockListOrGridValue(value: unknown): value is BlockStructureValue {
  return isBlockStructure(value) && !isRichTextValue(value);
}

/**
 * True for a RichText value carrying a block structure under `blocks`.
 */
export function isRteWithBlocks(value: unknown): value is RichTextBlockValue {
  return isRichTextValue(value);
}

/**
 * Creates an empty value for a block editor, used when the property has no value yet.
 */
export function createEmptyBlockValue(kind: BlockEditorKind): Record<string, unknown> {
  const blocks = {
    layout: { [BLOCK_EDITOR_ALIASES[kind]]: [] },
    contentData: [],
    settingsData: [],
    expose: [],
  };
  return kind === "RichText" ? { markup: "", blocks } : blocks;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Error for a block structure field that is present but has the wrong shape. Such a value is
 * never silently reset, because rewriting it would drop the existing blocks' entries in it.
 */
export function malformedBlockStructureError(field: string, expected: string): ToolValidationError {
  return new ToolValidationError({
    title: "Malformed block structure",
    detail: `Property has a malformed block structure and cannot be safely modified: '${field}' is present but is not ${expected}`
  });
}

/**
 * Initialises `target[key]` when it is missing (undefined/null); throws when it is present but
 * fails `isValid`.
 */
function ensureField(
  target: Record<string, unknown>,
  key: string,
  expected: string,
  isValid: (value: unknown) => boolean,
  createDefault: () => unknown,
  fieldLabel: string = key
): void {
  const current = target[key];
  if (current === undefined || current === null) {
    target[key] = createDefault();
  } else if (!isValid(current)) {
    throw malformedBlockStructureError(fieldLabel, expected);
  }
}

/**
 * Normalises a RichText property value in place so it carries a block structure: a missing
 * `markup`, `blocks`, `blocks.contentData` or `blocks.settingsData` is initialised; a present but
 * malformed one throws instead of being overwritten.
 */
export function normaliseRichTextBlockValue(rte: Record<string, unknown>): void {
  ensureField(rte, "markup", "a string", v => typeof v === "string", () => "");
  ensureField(rte, "blocks", "an object", isPlainObject, () => createEmptyBlockValue("RichText").blocks);
  // ensureField guarantees `blocks` is now a plain object.
  const blocks = rte.blocks as Record<string, unknown>;
  ensureField(blocks, "contentData", "an array", Array.isArray, () => [], "blocks.contentData");
  ensureField(blocks, "settingsData", "an array", Array.isArray, () => [], "blocks.settingsData");
}

/**
 * Returns the top-level block container of a property value, normalising a missing `layout`,
 * layout array for the editor, or `expose` array in place so callers can mutate them.
 * Only the top-level container is returned, never a block structure nested inside a block.
 *
 * @returns The container, or null if the value doesn't match the editor kind's structure.
 * @throws ToolValidationError when `layout`, its editor array, or `expose` is present but malformed.
 */
export function getTopLevelBlockContainer(
  value: unknown,
  kind: BlockEditorKind
): (DiscoveredBlockArrays & { layout: BlockLayout; expose: BlockExposeItem[]; layoutItems: BlockLayoutItem[] }) | null {
  let raw: BlockStructureValue;
  if (kind === "RichText") {
    if (!isRteWithBlocks(value)) {
      return null;
    }
    raw = value.blocks;
  } else {
    if (!isBlockListOrGridValue(value)) {
      return null;
    }
    raw = value;
  }

  const layoutAlias = BLOCK_EDITOR_ALIASES[kind];
  ensureField(raw, "layout", "an object", isPlainObject, () => ({}));
  // ensureField guarantees `layout` is a plain object, its editor entry an array, and `expose` an array.
  const layout = raw.layout as BlockLayout;
  ensureField(layout, layoutAlias, "an array", Array.isArray, () => [], `layout['${layoutAlias}']`);
  ensureField(raw, "expose", "an array", Array.isArray, () => []);

  // The first discovered entry is always the top-level container (discovery pushes it before recursing).
  const [topLevel] = discoverAllBlockArrays(value, "root");
  return {
    ...topLevel,
    layout,
    expose: raw.expose as BlockExposeItem[],
    layoutItems: layout[layoutAlias],
  };
}

/**
 * Builds a contentData/settingsData entry.
 */
export function buildBlockEntry(
  key: string,
  contentTypeKey: string,
  properties: BlockPropertyValueInput[]
): BlockDataItem {
  return {
    key,
    contentTypeKey,
    values: properties.map(p => ({
      alias: p.alias,
      culture: p.culture ?? null,
      segment: p.segment ?? null,
      value: p.value,
    })),
  };
}

/**
 * Builds a layout entry. BlockGrid entries carry columnSpan/rowSpan/areas; BlockList and
 * RichText entries only carry contentKey (and settingsKey when present).
 */
export function buildLayoutEntry(
  kind: BlockEditorKind,
  options: {
    /** The layout item's own key (Umbraco 19+). */
    layoutKey?: string;
    contentKey: string;
    settingsKey?: string | null;
    /** True when contentKey references a Library Element rather than local contentData. */
    isExternalContent?: boolean;
    columnSpan?: number;
    rowSpan?: number;
    areaKeys?: string[];
  }
): BlockLayoutItem {
  const entry: BlockLayoutItem = options.layoutKey
    ? { key: options.layoutKey, contentKey: options.contentKey }
    : { contentKey: options.contentKey };
  if (options.settingsKey) {
    entry.settingsKey = options.settingsKey;
  }
  if (options.isExternalContent) {
    entry.isExternalContent = true;
  }
  if (kind === "BlockGrid") {
    entry.columnSpan = options.columnSpan ?? DEFAULT_GRID_COLUMN_SPAN;
    entry.rowSpan = options.rowSpan ?? DEFAULT_GRID_ROW_SPAN;
    entry.areas = (options.areaKeys ?? []).map(key => ({ key, items: [] }));
  }
  return entry;
}

/**
 * Builds expose entries for a new block: one per culture (null for invariant).
 * Umbraco 19 removed segment from block expose entries (BlockItemVariation).
 */
export function buildExposeEntries(
  contentKey: string,
  cultures: Array<string | null>
): BlockExposeItem[] {
  const unique = Array.from(new Set(cultures.length > 0 ? cultures : [null]));
  return unique.map(culture => ({ contentKey, culture }));
}

/**
 * Inserts an item into an array relative to a sibling identified by key.
 * Mutates the array in place.
 *
 * @returns true if inserted; false when a before/after sibling key isn't present in the array.
 */
export function insertAtPosition<T>(
  items: T[],
  item: T,
  placement: BlockPlacement,
  keyOf: (item: T) => string
): boolean {
  switch (placement.position) {
    case "prepend":
      items.unshift(item);
      return true;
    case "append":
      items.push(item);
      return true;
    case "before":
    case "after": {
      const index = items.findIndex(i => keyOf(i) === placement.contentKey);
      if (index === -1) {
        return false;
      }
      items.splice(placement.position === "before" ? index : index + 1, 0, item);
      return true;
    }
  }
}

/**
 * Finds a layout item by contentKey — or by the layout item's own key (Umbraco 19+), which is
 * the only unambiguous handle when the same Library Element is placed more than once —
 * searching BlockGrid areas recursively.
 */
export function findLayoutLocation(
  items: BlockLayoutItem[],
  contentKey: string,
  parent?: BlockLayoutItem,
  areaKey?: string
): LayoutLocation | null {
  for (let index = 0; index < items.length; index++) {
    const entry = items[index];
    if (entry.contentKey === contentKey || (entry.key !== undefined && entry.key === contentKey)) {
      return { items, index, entry, parent, areaKey };
    }
    for (const area of entry.areas ?? []) {
      const found = findLayoutLocation(area.items ?? [], contentKey, entry, area.key);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

/**
 * Collects the contentKeys of every block nested inside a BlockGrid layout item's areas.
 */
export function collectNestedAreaContentKeys(entry: BlockLayoutItem): string[] {
  const keys: string[] = [];
  for (const area of entry.areas ?? []) {
    for (const child of area.items ?? []) {
      keys.push(child.contentKey, ...collectNestedAreaContentKeys(child));
    }
  }
  return keys;
}

/**
 * Removes a block from a top-level container: its layout entry, contentData entry, settingsData
 * entry (resolved via the layout entry's settingsKey) and every expose entry. Mutates in place.
 * For a Library (external) block only the layout and settings entries are removed (it has no
 * local contentData or expose entries, and the Element itself is left untouched).
 * Callers must check for nested area children first; this does not cascade.
 *
 * @returns The removed layout entry, or null if a local block isn't in contentData.
 */
export function removeBlockFromContainer(
  container: DiscoveredBlockArrays & { expose: BlockExposeItem[] },
  location: LayoutLocation
): { layoutEntry: BlockLayoutItem; settingsKey: string | null } | null {
  const contentKey = location.entry.contentKey;
  const isExternal = location.entry.isExternalContent === true;
  // A Library (external) block has no local contentData — only the reference is removed,
  // the Element itself is left untouched.
  const contentIndex = isExternal ? -1 : container.contentData.findIndex(b => b.key === contentKey);
  if (!isExternal && contentIndex === -1) {
    return null;
  }

  const settingsKey = location.entry.settingsKey ?? null;
  location.items.splice(location.index, 1);
  if (contentIndex !== -1) {
    container.contentData.splice(contentIndex, 1);
  }

  if (settingsKey) {
    const settingsIndex = container.settingsData.findIndex(b => b.key === settingsKey);
    if (settingsIndex !== -1) {
      container.settingsData.splice(settingsIndex, 1);
    }
  }

  if (!isExternal) {
    for (let i = container.expose.length - 1; i >= 0; i--) {
      if (container.expose[i].contentKey === contentKey) {
        container.expose.splice(i, 1);
      }
    }
  }

  return { layoutEntry: location.entry, settingsKey };
}

// ---------------------------------------------------------------------------------------------
// RichText markup
// ---------------------------------------------------------------------------------------------

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rteBlockElementPattern(contentKey: string): RegExp {
  const key = escapeRegExp(contentKey);
  return new RegExp(
    `<(umb-rte-block(?:-inline)?)\\b[^>]*\\bdata-content-key=["']${key}["'][^>]*?(?:/>|>[\\s\\S]*?</\\1>)`,
    "i"
  );
}

/**
 * Builds the markup element the RichText editor stores for a block.
 */
export function buildRteBlockElement(contentKey: string, inline: boolean = false): string {
  const tag = inline ? "umb-rte-block-inline" : "umb-rte-block";
  return `<${tag} data-content-key="${contentKey}"><!--Umbraco-Block--></${tag}>`;
}

/**
 * Finds a block's element in RichText markup.
 */
export function findRteBlockElement(markup: string, contentKey: string): { start: number; end: number } | null {
  const match = rteBlockElementPattern(contentKey).exec(markup ?? "");
  if (!match) {
    return null;
  }
  return { start: match.index, end: match.index + match[0].length };
}

/**
 * Inserts a block element into RichText markup relative to a sibling block's element.
 * Inline blocks appended/prepended are wrapped in a paragraph so they stay valid markup.
 *
 * @returns The new markup, or null if a before/after sibling isn't present in the markup.
 */
export function insertRteBlockElement(
  markup: string,
  element: string,
  placement: BlockPlacement,
  inline: boolean = false
): string | null {
  const current = markup ?? "";
  const standalone = inline ? `<p>${element}</p>` : element;
  switch (placement.position) {
    case "prepend":
      return standalone + current;
    case "append":
      return current + standalone;
    case "before":
    case "after": {
      const sibling = findRteBlockElement(current, placement.contentKey);
      if (!sibling) {
        return null;
      }
      const at = placement.position === "before" ? sibling.start : sibling.end;
      return current.slice(0, at) + element + current.slice(at);
    }
  }
}

/**
 * Removes a block's element from RichText markup. A paragraph that directly wraps only the removed
 * element (as an inline block's does) is removed with it; other markup is left untouched.
 *
 * @returns The new markup, or null if the element isn't present.
 */
export function removeRteBlockElement(markup: string, contentKey: string): string | null {
  const found = findRteBlockElement(markup, contentKey);
  if (!found) {
    return null;
  }
  let { start, end } = found;
  const openingParagraph = /<p\b[^>]*>\s*$/i.exec(markup.slice(0, start));
  const closingParagraph = /^\s*<\/p>/i.exec(markup.slice(end));
  if (openingParagraph && closingParagraph) {
    start -= openingParagraph[0].length;
    end += closingParagraph[0].length;
  }
  return markup.slice(0, start) + markup.slice(end);
}

/**
 * Points a block's RichText markup element at a new contentKey (used when a block is transferred
 * to, or disconnected from, the Library). Returns null when no element for oldKey exists.
 */
export function rekeyRteBlockElement(markup: string, oldKey: string, newKey: string): string | null {
  const found = findRteBlockElement(markup, oldKey);
  if (!found) {
    return null;
  }
  const element = markup.slice(found.start, found.end);
  const rekeyed = element.replace(
    new RegExp(`(\\bdata-content-key=["'])${escapeRegExp(oldKey)}(["'])`, "i"),
    `$1${newKey}$2`
  );
  return markup.slice(0, found.start) + rekeyed + markup.slice(found.end);
}

// ---------------------------------------------------------------------------------------------
// Data type block configuration
// ---------------------------------------------------------------------------------------------

/**
 * Reads the `blocks` configuration from a data type's configuration values.
 */
export function getBlockTypeConfigurations(
  dataTypeValues: Array<{ alias: string; value?: unknown }> | null | undefined
): BlockTypeConfiguration[] {
  const blocks = dataTypeValues?.find(v => v.alias === "blocks")?.value;
  return Array.isArray(blocks) ? (blocks as BlockTypeConfiguration[]) : [];
}

/**
 * Finds the block type configuration for an element type.
 */
export function findBlockTypeConfiguration(
  configs: BlockTypeConfiguration[],
  contentElementTypeKey: string
): BlockTypeConfiguration | undefined {
  return configs.find(c => c.contentElementTypeKey === contentElementTypeKey);
}

/**
 * Finds a named area on a parent block type's configuration.
 */
export function findAreaConfiguration(
  configs: BlockTypeConfiguration[],
  parentContentTypeKey: string,
  areaKey: string
): BlockGridAreaConfiguration | undefined {
  return findBlockTypeConfiguration(configs, parentContentTypeKey)?.areas?.find(a => a.key === areaKey);
}

/**
 * Checks whether a block type may be placed in a BlockGrid area.
 * Unset flags are treated as allowed; a non-empty specifiedAllowance restricts the area to the
 * listed element types and block groups.
 *
 * @returns null if allowed, otherwise the reason it isn't.
 */
export function checkAllowedInArea(
  blockConfig: BlockTypeConfiguration,
  area: BlockGridAreaConfiguration
): string | null {
  if (blockConfig.allowInAreas === false) {
    return `Element type '${blockConfig.contentElementTypeKey}' is not allowed in areas`;
  }
  const allowance = area.specifiedAllowance ?? [];
  if (allowance.length === 0) {
    return null;
  }
  const allowed = allowance.some(a =>
    (a.elementTypeKey && a.elementTypeKey === blockConfig.contentElementTypeKey) ||
    (a.groupKey && blockConfig.groupKey && a.groupKey === blockConfig.groupKey)
  );
  return allowed
    ? null
    : `Element type '${blockConfig.contentElementTypeKey}' is not allowed in area '${area.alias ?? area.key}'`;
}
