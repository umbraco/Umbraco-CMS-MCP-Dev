/**
 * Pure helper functions for block structure discovery and traversal.
 * Used by update-block-property, create-document-block and delete-document-block to navigate
 * BlockList, BlockGrid, and RichText blocks.
 */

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
 * @returns Array of discovered block arrays with their paths
 */
export function discoverAllBlockArrays(value: unknown, path: string = "root"): DiscoveredBlockArrays[] {
  const results: DiscoveredBlockArrays[] = [];

  // Base case: null, undefined, or not an object
  if (!value || typeof value !== "object") {
    return results;
  }

  // Check for RichText structure at the top level (document property is an RTE)
  // This handles the case where the document property itself is an RTE
  if (isRichTextValue(value)) {
    const nestedResults = discoverAllBlockArrays(value.blocks, `${path}.blocks`);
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
      path
    });

    // Now recursively check each block in contentData for nested structures
    value.contentData.forEach((block: BlockDataItem, index: number) => {
      if (block.values && Array.isArray(block.values)) {
        block.values.forEach((prop, propIndex: number) => {
          const propPath = `${path}.contentData[${index}].values[${propIndex}](${prop.alias})`;

          // Check for RichText blocks structure (nested RTE inside blocks)
          if (isRichTextValue(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value.blocks, `${propPath}.blocks`);
            results.push(...nestedResults);
          }
          // Check for direct nested block structures (BlockList/BlockGrid nested inside blocks)
          else if (isBlockStructure(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value, propPath);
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
            const nestedResults = discoverAllBlockArrays(prop.value.blocks, `${propPath}.blocks`);
            results.push(...nestedResults);
          }
          // Check for direct nested block structures (BlockList/BlockGrid nested inside blocks)
          else if (isBlockStructure(prop.value)) {
            const nestedResults = discoverAllBlockArrays(prop.value, propPath);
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
