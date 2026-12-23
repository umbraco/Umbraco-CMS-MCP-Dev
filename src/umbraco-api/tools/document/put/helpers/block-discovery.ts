/**
 * Pure helper functions for block structure discovery and traversal.
 * Used by update-block-property, create-document-block and delete-document-block to navigate
 * BlockList, BlockGrid, and RichText blocks.
 */

import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import type { BlockLayoutItem } from "./block-builder.js";

/**
 * Represents a single block data item within a BlockList, BlockGrid, or RichText structure.
 */
export interface BlockDataItem {
  key: string;
  contentTypeKey: string;
  values: Array<{
    alias: string;
    culture?: string | null;
    segment?: string | null;
    value?: unknown;
    editorAlias?: string;
  }>;
}

/**
 * An entry in a block value's `expose` array. A block (and everything nested in it) is only
 * rendered for the culture/segment combinations it is exposed for.
 */
export interface BlockExposeItem {
  contentKey: string;
  culture?: string | null;
  segment?: string | null;
}

/**
 * A block value's `layout` object, keyed by editor alias
 * (e.g. "Umbraco.BlockList", "Umbraco.BlockGrid", "Umbraco.RichText").
 */
export type BlockLayout = Record<string, BlockLayoutItem[]>;

/**
 * A BlockList/BlockGrid value, or the `blocks` part of a RichText value: an object carrying
 * `contentData` and `settingsData` arrays. Other fields (`layout`, `expose`) are not yet verified.
 */
export interface BlockStructureValue {
  contentData: BlockDataItem[];
  settingsData: BlockDataItem[];
  layout?: unknown;
  expose?: unknown;
  [extra: string]: unknown;
}

/**
 * A RichText value carrying a block structure under `blocks`.
 */
export interface RichTextBlockValue {
  markup: unknown;
  blocks: BlockStructureValue;
  [extra: string]: unknown;
}

/**
 * Represents a discovered set of block arrays with their location path.
 * `layout` and `expose` are references to the same objects/arrays held in the block value,
 * so mutating them mutates the value in place. They are undefined only when the source value
 * omits them entirely.
 */
export interface DiscoveredBlockArrays {
  contentData: BlockDataItem[];
  settingsData: BlockDataItem[];
  layout?: BlockLayout;
  expose?: BlockExposeItem[];
  path: string;
  /**
   * Key of the block whose property value holds this container (a contentData or settingsData
   * key one level up). Null (or absent) for the property's top-level container.
   */
  nestedInBlockKey?: string | null;
}

/**
 * Result of finding a block by key.
 */
export interface FoundBlock {
  block: BlockDataItem;
  arrayRef: BlockDataItem[];
  path: string;
}

/**
 * Checks if a value is a RichText structure.
 * RichText values have: { markup: "...", blocks: { layout: {}, contentData: [], settingsData: [], expose: [] } }
 *
 * @param value - The value to check
 * @returns true if the value is a RichText structure
 */
export function isRichTextValue(value: unknown): value is RichTextBlockValue {
  if (!value || typeof value !== "object") {
    return false;
  }
  if (!("markup" in value)) {
    return false;
  }
  const blocks = (value as { blocks?: unknown }).blocks;
  if (!blocks || typeof blocks !== "object") {
    return false;
  }
  const { contentData, settingsData } = blocks as { contentData?: unknown; settingsData?: unknown };
  return Array.isArray(contentData) && Array.isArray(settingsData);
}

/**
 * Checks if a value is a BlockList/BlockGrid structure (has contentData and settingsData arrays).
 *
 * @param value - The value to check
 * @returns true if the value has block structure
 */
export function isBlockStructure(value: unknown): value is BlockStructureValue {
  if (!value || typeof value !== "object") {
    return false;
  }
  const { contentData, settingsData } = value as { contentData?: unknown; settingsData?: unknown };
  return Array.isArray(contentData) && Array.isArray(settingsData);
}

/**
 * Recursively discovers all block arrays (contentData and settingsData) in a value structure.
 * This handles nested blocks in RichText editors and deeply nested block structures.
 *
 * @param value - The value to search within
 * @param path - The current path (for debugging/error messages)
 * @param nestedInBlockKey - Key of the block whose property holds `value` (null at the top level)
 * @returns Array of discovered block arrays with their paths
 */
export function discoverAllBlockArrays(
  value: unknown,
  path: string = "root",
  nestedInBlockKey: string | null = null
): DiscoveredBlockArrays[] {
  const results: DiscoveredBlockArrays[] = [];

  // Base case: null, undefined, or not an object
  if (!value || typeof value !== "object") {
    return results;
  }

  // Check for RichText structure at the top level (document property is an RTE)
  // This handles the case where the document property itself is an RTE
  if (isRichTextValue(value)) {
    const nestedResults = discoverAllBlockArrays(value.blocks, `${path}.blocks`, nestedInBlockKey);
    results.push(...nestedResults);
    return results;
  }

  // Check if this value has contentData and settingsData arrays (BlockList/BlockGrid or blocks from RTE)
  if (isBlockStructure(value)) {
    results.push({
      contentData: value.contentData,
      settingsData: value.settingsData,
      layout: value.layout && typeof value.layout === "object" ? (value.layout as BlockLayout) : undefined,
      expose: Array.isArray(value.expose) ? (value.expose as BlockExposeItem[]) : undefined,
      path,
      nestedInBlockKey
    });

    // Now recursively check each block in contentData for nested structures
    value.contentData.forEach((block: BlockDataItem, index: number) => {
      if (block.values && Array.isArray(block.values)) {
        block.values.forEach((prop, propIndex: number) => {
          const propPath = `${path}.contentData[${index}].values[${propIndex}](${prop.alias})`;

          // Check for RichText blocks structure (nested RTE inside blocks)
          if (isRichTextValue(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value.blocks, `${propPath}.blocks`, block.key);
            results.push(...nestedResults);
          }
          // Check for direct nested block structures (BlockList/BlockGrid nested inside blocks)
          else if (isBlockStructure(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value, propPath, block.key);
            results.push(...nestedResults);
          }
        });
      }
    });

    // Check settingsData blocks too
    value.settingsData.forEach((block: BlockDataItem, index: number) => {
      if (block.values && Array.isArray(block.values)) {
        block.values.forEach((prop, propIndex: number) => {
          const propPath = `${path}.settingsData[${index}].values[${propIndex}](${prop.alias})`;

          // Check for RichText blocks structure (nested RTE inside blocks)
          if (isRichTextValue(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value.blocks, `${propPath}.blocks`, block.key);
            results.push(...nestedResults);
          }
          // Check for direct nested block structures (BlockList/BlockGrid nested inside blocks)
          else if (isBlockStructure(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value, propPath, block.key);
            results.push(...nestedResults);
          }
        });
      }
    });
  }

  return results;
}

/**
 * Find a block by contentKey across all discovered block arrays.
 *
 * @param discoveredArrays - Array of discovered block structures
 * @param contentKey - The UUID key identifying the block
 * @param blockType - Whether to search in "content" or "settings" data
 * @returns The found block with its array reference and path, or null if not found
 */
export function findBlockByKey(
  discoveredArrays: DiscoveredBlockArrays[],
  contentKey: string,
  blockType: "content" | "settings"
): FoundBlock | null {
  for (const discovered of discoveredArrays) {
    const array = blockType === "content" ? discovered.contentData : discovered.settingsData;
    const block = array.find((b: BlockDataItem) => b.key === contentKey);
    if (block) {
      return { block, arrayRef: array, path: discovered.path };
    }
  }
  return null;
}

/**
 * Finds a layout item that references a Library Element (Umbraco 19+ reusable content,
 * `isExternalContent: true`) by its contentKey or layout key, across all discovered block arrays
 * (BlockGrid areas included). Such blocks have no local contentData: their content lives in the
 * Element and is edited with the element tools.
 */
export function findExternalLayoutReference(
  discoveredArrays: DiscoveredBlockArrays[],
  key: string
): { contentKey: string; settingsKey?: string | null; path: string } | null {
  const search = (items: BlockLayoutItem[], path: string): { contentKey: string; settingsKey?: string | null; path: string } | null => {
    for (const item of items ?? []) {
      if (!item || typeof item !== "object") continue;
      if (item.isExternalContent === true && (item.contentKey === key || item.key === key)) {
        return { contentKey: item.contentKey, settingsKey: item.settingsKey ?? null, path };
      }
      for (const area of item.areas ?? []) {
        const found = search(area?.items ?? [], path);
        if (found) return found;
      }
    }
    return null;
  };
  for (const discovered of discoveredArrays) {
    for (const items of Object.values(discovered.layout ?? {})) {
      const found = search(items, discovered.path);
      if (found) return found;
    }
  }
  return null;
}

/**
 * A layout item together with where it sits: the BlockGrid area (and the block owning it) it is
 * placed in, if any.
 */
interface LayoutItemPlacement {
  item: BlockLayoutItem;
  parent: BlockLayoutItem | null;
  areaKey: string | null;
}

function* walkLayoutItems(
  items: unknown,
  parent: BlockLayoutItem | null = null,
  areaKey: string | null = null
): Generator<LayoutItemPlacement> {
  if (!Array.isArray(items)) return;
  for (const item of items as BlockLayoutItem[]) {
    if (!item || typeof item !== "object") continue;
    yield { item, parent, areaKey };
    for (const area of Array.isArray(item.areas) ? item.areas : []) {
      yield* walkLayoutItems(area?.items, item, area?.key ?? null);
    }
  }
}

function* walkContainerLayout(discovered: DiscoveredBlockArrays): Generator<LayoutItemPlacement> {
  for (const items of Object.values(discovered.layout ?? {})) {
    yield* walkLayoutItems(items);
  }
}

/**
 * What a block key is matched against:
 * - "content": contentData entry keys (what update-block-property edits for blockType "content").
 * - "settings": settingsData entry keys (blockType "settings").
 * - "layout": layout entries, by contentKey or by the layout entry's own key (what the delete/move
 *   tools act on; a Library Element placed more than once has one layout entry per placement).
 */
export type BlockKeyTarget = "content" | "settings" | "layout";

/**
 * Where a block matching a key sits in a property's block tree.
 */
export interface BlockKeyMatch {
  /** Path of the block container holding the match, e.g. `property(main).contentData[1].values[0](inner)`. */
  path: string;
  /** Key of the block whose property value holds that container; null for the property's top level. */
  nestedInBlockKey: string | null;
  /** BlockGrid only: contentKey of the block owning the area the block is placed in; null outside an area. */
  parentContentKey: string | null;
  /** BlockGrid only: the area the block is placed in; null outside an area. */
  areaKey: string | null;
  /** The layout entry's own key (Umbraco 19+), when the block has a layout entry that carries one. */
  layoutKey: string | null;
  /** True when the match is a layout reference to a Library Element (no local contentData). */
  isLibraryElement: boolean;
}

function toMatch(discovered: DiscoveredBlockArrays, placement: LayoutItemPlacement | null): BlockKeyMatch {
  return {
    path: discovered.path,
    nestedInBlockKey: discovered.nestedInBlockKey ?? null,
    parentContentKey: placement?.parent?.contentKey ?? null,
    areaKey: placement?.parent ? placement.areaKey : null,
    layoutKey: typeof placement?.item.key === "string" ? placement.item.key : null,
    isLibraryElement: placement?.item.isExternalContent === true,
  };
}

/**
 * Finds every block in a property's block tree (all discovered containers, BlockGrid areas and
 * blocks nested inside other blocks' properties included) that a key identifies. More than one
 * match means the key is ambiguous: a tool acting on "the" block with that key would have to pick
 * one, so callers should refuse instead (see ambiguousBlockKeyError).
 */
export function findBlockKeyMatches(
  discoveredArrays: DiscoveredBlockArrays[],
  key: string,
  target: BlockKeyTarget
): BlockKeyMatch[] {
  const matches: BlockKeyMatch[] = [];
  for (const discovered of discoveredArrays) {
    if (target === "layout") {
      for (const placement of walkContainerLayout(discovered)) {
        if (placement.item.contentKey === key || (placement.item.key !== undefined && placement.item.key === key)) {
          matches.push(toMatch(discovered, placement));
        }
      }
      continue;
    }
    const entries = target === "content" ? discovered.contentData : discovered.settingsData;
    const placements = Array.from(walkContainerLayout(discovered)).filter(p =>
      target === "content" ? p.item.contentKey === key : p.item.settingsKey === key
    );
    let matchIndex = 0;
    for (const entry of entries) {
      if (entry?.key === key) {
        // Pair the n-th data entry with the n-th layout entry pointing at it, where there is one.
        matches.push(toMatch(discovered, placements[matchIndex] ?? null));
        matchIndex++;
      }
    }
  }
  return matches;
}

function describeMatch(match: BlockKeyMatch): string {
  const parts = [match.path];
  if (match.nestedInBlockKey) parts.push(`inside block '${match.nestedInBlockKey}'`);
  if (match.parentContentKey) parts.push(`in area '${match.areaKey}' of block '${match.parentContentKey}'`);
  if (match.layoutKey) parts.push(`layout key '${match.layoutKey}'`);
  if (match.isLibraryElement) parts.push("Library Element reference");
  return parts.join(", ");
}

/**
 * The error a block tool returns, without changing anything, when the key it was given matches
 * more than one block. Lists every match's location so the caller can tell them apart.
 */
export function ambiguousBlockKeyError(
  key: string,
  matches: BlockKeyMatch[],
  propertyKey: string,
  target: BlockKeyTarget
): ToolValidationError {
  const what = target === "settings" ? "settings entries" : "blocks";
  const allLibraryPlacements = target === "layout" && matches.every(m => m.isLibraryElement && m.layoutKey);
  const hint = allLibraryPlacements
    ? "The same Library Element is placed more than once; pass one placement's layout key instead of the Element id."
    : "Block keys should be unique within a property; this usually happens when a block is copied together with its nested blocks' keys. Give the duplicates unique keys first: in a document, for example, delete the copy (by its own key or layout key) and create it again with create-document-block, which gives nested blocks fresh keys.";
  return new ToolValidationError({
    title: "Ambiguous block key",
    detail: `Key '${key}' matches ${matches.length} ${what} in property '${propertyKey}', so it does not identify one block. Nothing was changed. Matches: ${matches.map((m, i) => `(${i + 1}) ${describeMatch(m)}`).join("; ")}. ${hint}`,
    extensions: { key, matches }
  });
}

/**
 * Throws ambiguousBlockKeyError when `key` matches more than one block in the tree.
 */
export function assertUnambiguousBlockKey(
  discoveredArrays: DiscoveredBlockArrays[],
  key: string,
  target: BlockKeyTarget,
  propertyKey: string
): void {
  const matches = findBlockKeyMatches(discoveredArrays, key, target);
  if (matches.length > 1) {
    throw ambiguousBlockKeyError(key, matches, propertyKey, target);
  }
}
