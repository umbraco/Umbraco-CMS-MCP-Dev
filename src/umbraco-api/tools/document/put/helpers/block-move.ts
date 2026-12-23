/**
 * Pure helper functions for moving a block within a BlockList, BlockGrid, or RichText property
 * value: reordering it within its container, or (BlockGrid) moving it to another area or to the
 * property root. Used by move-document-block and move-element-block. Nothing in here calls the
 * Management API; everything mutates the given (already loaded) property value in place.
 */

import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import {
  checkAllowedInArea,
  findAreaConfiguration,
  findBlockTypeConfiguration,
  findLayoutLocation,
  findRteBlockElement,
  type BlockEditorKind,
  type BlockEditorValue,
  type BlockGridAreaConfiguration,
  type BlockLayoutItem,
  type BlockTypeConfiguration,
  type LayoutLocation
} from "./block-builder.js";
import { assertUnambiguousBlockKey, discoverAllBlockArrays } from "./block-discovery.js";
import type { BlockPropertyContext } from "./document-block-context.js";

/**
 * The destination container of a move (BlockGrid only). Omit both to stay in the block's own
 * container; both null for the property root; both set for that area of that block.
 */
export interface BlockMoveDestination {
  parentContentKey?: string | null;
  areaKey?: string | null;
}

export type BlockMoveTarget = BlockMoveDestination & (
  | { position: "first" | "last" }
  | { position: "before" | "after"; relativeToContentKey: string }
);

/**
 * What a BlockGrid move into another container needs from the data type configuration and the
 * block values. Built by the tool handler (see resolveGridMoveOptions).
 */
export interface GridMoveOptions {
  blockConfigs: BlockTypeConfiguration[];
  /** The data type's gridColumns: the column count of the property root (default 12). */
  gridColumns: number;
  /** The data type's validationLimit.max: the most blocks allowed at the property root. */
  rootMaxAllowed: number | null;
  /** The element type of a block, by contentKey (contentData entry, or Library Element). */
  contentTypeKeyOf: (contentKey: string) => string | undefined;
}

export interface BlockMoveResult {
  /** False when the block was already at the requested position (nothing changed). */
  moved: boolean;
  /** contentKeys of the container the block lives in, in their new order. */
  blockOrder: string[];
  /** For a BlockGrid area: the block that owns the area. Null for the property's root container. */
  parentContentKey: string | null;
  /** For a BlockGrid area: the area key. Null for the property's root container. */
  areaKey: string | null;
}

function describeContainer(location: Pick<LayoutLocation, "parent" | "areaKey">): string {
  return location.parent
    ? `area '${location.areaKey}' of block '${location.parent.contentKey}'`
    : "the root of the property";
}

function blockNotFoundError(contentKey: string, propertyKey: string, availableKeys: string[]): ToolValidationError {
  return new ToolValidationError({
    title: "Block not found",
    detail: `No block with contentKey '${contentKey}' exists in property '${propertyKey}'`,
    extensions: { availableContentKeys: availableKeys }
  });
}

function collectAllLayoutKeys(items: BlockLayoutItem[]): string[] {
  const keys: string[] = [];
  for (const item of items) {
    keys.push(item.contentKey);
    for (const area of item.areas ?? []) {
      keys.push(...collectAllLayoutKeys(area.items ?? []));
    }
  }
  return keys;
}

/**
 * Computes the order a set of keys should have after moving `contentKey` to `target`.
 * Both keys must already be in `order`. Returns a new array.
 */
export function reorderKeys(order: string[], contentKey: string, target: BlockMoveTarget): string[] {
  const without = order.filter(k => k !== contentKey);
  switch (target.position) {
    case "first":
      return [contentKey, ...without];
    case "last":
      return [...without, contentKey];
    case "before":
    case "after": {
      if (target.relativeToContentKey === contentKey) {
        return [...order];
      }
      const index = without.indexOf(target.relativeToContentKey);
      const insertAt = target.position === "before" ? index : index + 1;
      return [...without.slice(0, insertAt), contentKey, ...without.slice(insertAt)];
    }
  }
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((k, i) => k === b[i]);
}

/**
 * Reorders a BlockList or BlockGrid block within its own layout container (the root layout, or
 * one BlockGrid area). The whole layout entry is moved, so its settingsKey, columnSpan, rowSpan and
 * nested areas travel with it. contentData/settingsData/expose are untouched.
 *
 * @throws ToolValidationError for an unknown block, an unknown relative block, or (BlockGrid) a
 *   relative block that lives in a different layout container.
 */
export function moveLayoutBlock(
  layoutItems: BlockLayoutItem[],
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string
): BlockMoveResult {
  const location = findLayoutLocation(layoutItems, contentKey);
  if (!location) {
    throw blockNotFoundError(contentKey, propertyKey, collectAllLayoutKeys(layoutItems));
  }

  const containerItems = location.items;
  const currentOrder = containerItems.map(i => i.contentKey);

  if (target.position === "before" || target.position === "after") {
    const relativeKey = target.relativeToContentKey;
    if (!currentOrder.includes(relativeKey)) {
      const relativeLocation = findLayoutLocation(layoutItems, relativeKey);
      if (relativeLocation) {
        throw new ToolValidationError({
          title: "Target in a different container",
          detail: `Block '${relativeKey}' is in ${describeContainer(relativeLocation)}, but block '${contentKey}' is in ${describeContainer(location)}. To move it into that container, also give the target's parentContentKey and areaKey (both null for the property root).`,
          extensions: { blocksInSameContainer: currentOrder }
        });
      }
      throw new ToolValidationError({
        title: "Relative block not found",
        detail: `No block with contentKey '${relativeKey}' exists in property '${propertyKey}'`,
        extensions: { blocksInSameContainer: currentOrder }
      });
    }
  }

  const newOrder = reorderKeys(currentOrder, contentKey, target);
  const moved = !sameOrder(currentOrder, newOrder);
  if (moved) {
    const byKey = new Map(containerItems.map(i => [i.contentKey, i]));
    containerItems.splice(0, containerItems.length, ...newOrder.map(k => byKey.get(k)!));
  }

  return {
    moved,
    blockOrder: newOrder,
    parentContentKey: location.parent?.contentKey ?? null,
    areaKey: location.areaKey ?? null
  };
}

// ---------------------------------------------------------------------------------------------
// RichText
// ---------------------------------------------------------------------------------------------

const RTE_BLOCK_KEY_PATTERN = /<umb-rte-block(?:-inline)?\b[^>]*\bdata-content-key=["']([^"']+)["']/gi;

/**
 * Returns the contentKeys of the blocks in RichText markup, in document order.
 */
export function getRteMarkupBlockOrder(markup: string): string[] {
  return Array.from((markup ?? "").matchAll(RTE_BLOCK_KEY_PATTERN), m => m[1]);
}

/**
 * How a block sits in RichText markup. Mirrors the backoffice's Tiptap schema, where
 * `umbRteBlock` is a block-level node and `umbRteBlockInline` an inline node:
 * - "block": a block-level unit — an <umb-rte-block>, or any block element wrapped alone in a
 *   paragraph (an inline block on its own line).
 * - "inline": an <umb-rte-block-inline> sitting among text inside a paragraph (or heading, list
 *   item, etc.).
 */
type RteBlockLevel = "block" | "inline";

interface RteBlockUnit {
  start: number;
  end: number;
  /** The <umb-rte-block(-inline)> element itself, without any wrapping paragraph. */
  element: string;
  inlineElement: boolean;
  wrapped: boolean;
  level: RteBlockLevel;
}

/**
 * Finds the span a block occupies in RichText markup: its element, widened to include a
 * paragraph that wraps only that element.
 */
function findRteBlockUnit(markup: string, contentKey: string): RteBlockUnit | null {
  const found = findRteBlockElement(markup, contentKey);
  if (!found) {
    return null;
  }
  let { start, end } = found;
  const element = markup.slice(start, end);
  const inlineElement = /^<umb-rte-block-inline\b/i.test(element);
  const openingParagraph = /<p\b[^>]*>\s*$/i.exec(markup.slice(0, start));
  const closingParagraph = /^\s*<\/p>/i.exec(markup.slice(end));
  const wrapped = Boolean(openingParagraph && closingParagraph);
  if (openingParagraph && closingParagraph) {
    start -= openingParagraph[0].length;
    end += closingParagraph[0].length;
  }
  return { start, end, element, inlineElement, wrapped, level: inlineElement && !wrapped ? "inline" : "block" };
}

/**
 * The markup to insert for a moved block, given the level of the place it is going to.
 * Returns null when the block can't validly go there (a block-level <umb-rte-block> can't be
 * placed among inline text).
 */
function markupForLevel(unit: RteBlockUnit, blockMarkup: string, level: RteBlockLevel): string | null {
  if (level === "block") {
    // An inline block taken out of running text needs its own paragraph at block level.
    return unit.level === "inline" ? `<p>${unit.element}</p>` : blockMarkup;
  }
  // Going among inline text: only an inline element may go there, without any wrapping paragraph.
  return unit.inlineElement ? unit.element : null;
}

/**
 * Moves a RichText block by relocating its element in the markup (before/after the relative
 * block, or to the very start/end of the markup). The layout is left as it is: as in the
 * backoffice, the markup alone decides where RichText blocks appear.
 *
 * Placement respects the backoffice's Tiptap schema: a paragraph wrapping only the block moves
 * with it; an inline block moved to block level (start/end, or next to a block-level block) is
 * wrapped in a paragraph; an inline block moved next to an inline block in running text loses
 * its wrapping paragraph; a block-level block can't be placed next to an inline block in running
 * text (that would put it inside a paragraph) and is refused.
 *
 * @throws ToolValidationError for an unknown block or relative block, or a block-level block
 *   targeted next to an inline block in running text.
 */
export function moveRichTextBlock(
  rteValue: BlockEditorValue,
  layoutItems: BlockLayoutItem[],
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string
): BlockMoveResult {
  const markup: string = rteValue.markup ?? "";
  const currentOrder = getRteMarkupBlockOrder(markup);
  const unit = findRteBlockUnit(markup, contentKey);
  if (!unit) {
    if (layoutItems.some(i => i.contentKey === contentKey)) {
      throw new ToolValidationError({
        title: "Block markup not found",
        detail: `Block '${contentKey}' has a layout entry but no <umb-rte-block> element in the markup`
      });
    }
    throw blockNotFoundError(contentKey, propertyKey, currentOrder);
  }

  const relativeKey = target.position === "before" || target.position === "after" ? target.relativeToContentKey : null;
  if (relativeKey && !currentOrder.includes(relativeKey)) {
    throw new ToolValidationError({
      title: "Relative block not found",
      detail: `No block with contentKey '${relativeKey}' exists in the markup of property '${propertyKey}'`,
      extensions: { blocksInSameContainer: currentOrder }
    });
  }

  // Refuse up front if the target can't hold this block, even if it is already in place.
  if (relativeKey && relativeKey !== contentKey) {
    const relativeLevel = findRteBlockUnit(markup, relativeKey)!.level;
    if (markupForLevel(unit, markup.slice(unit.start, unit.end), relativeLevel) === null) {
      throw new ToolValidationError({
        title: "Cannot place block inside text",
        detail: `Block '${relativeKey}' is an inline block inside a paragraph of text, and block '${contentKey}' is a block-level block, which can't be placed inside a paragraph. Move it relative to a block-level block, or to the first/last position, instead.`,
        extensions: { blocksInSameContainer: currentOrder }
      });
    }
  }

  // Already in place? first/last compare against the markup edges; before/after against block order.
  let alreadyInPlace: boolean;
  switch (target.position) {
    case "first":
      alreadyInPlace = markup.slice(0, unit.start).trim() === "";
      break;
    case "last":
      alreadyInPlace = markup.slice(unit.end).trim() === "";
      break;
    default:
      alreadyInPlace = sameOrder(currentOrder, reorderKeys(currentOrder, contentKey, target));
  }

  if (!alreadyInPlace) {
    const blockMarkup = markup.slice(unit.start, unit.end);
    const remaining = markup.slice(0, unit.start) + markup.slice(unit.end);
    let newMarkup: string;
    if (target.position === "first" || target.position === "last") {
      const standalone = markupForLevel(unit, blockMarkup, "block")!;
      newMarkup = target.position === "first" ? standalone + remaining : remaining + standalone;
    } else {
      const relativeUnit = relativeKey ? findRteBlockUnit(remaining, relativeKey) : null;
      if (!relativeUnit) {
        throw new ToolValidationError({
          title: "Relative block markup not found",
          detail: `Relative block '${relativeKey}' markup could not be re-located in property '${propertyKey}' after removing the markup of moved block '${contentKey}'`,
          extensions: {
            contentKey,
            relativeToContentKey: relativeKey,
            blocksInSameContainer: currentOrder
          }
        });
      }
      const insert = markupForLevel(unit, blockMarkup, relativeUnit.level)!;
      const at = target.position === "before" ? relativeUnit.start : relativeUnit.end;
      newMarkup = remaining.slice(0, at) + insert + remaining.slice(at);
    }
    rteValue.markup = newMarkup;
  }

  return {
    moved: !alreadyInPlace,
    blockOrder: getRteMarkupBlockOrder(rteValue.markup ?? ""),
    parentContentKey: null,
    areaKey: null
  };
}

/**
 * True when the target names a destination container (parentContentKey and/or areaKey given,
 * null included).
 */
export function hasDestination(target: BlockMoveDestination): boolean {
  return target.parentContentKey !== undefined || target.areaKey !== undefined;
}

/**
 * Checks a destination is complete: both null (the property root) or both set (an area).
 *
 * @returns The destination area, or null for the property root.
 * @throws ToolValidationError when only one of the two is given.
 */
function parseDestination(target: BlockMoveDestination): { parentContentKey: string; areaKey: string } | null {
  const { parentContentKey, areaKey } = target;
  if (parentContentKey && areaKey) {
    return { parentContentKey, areaKey };
  }
  if (parentContentKey == null && areaKey == null) {
    return null;
  }
  throw new ToolValidationError({
    title: "Incomplete destination",
    detail: "target.parentContentKey and target.areaKey must be given together: both set to move into that area of that block, or both null to move to the property root"
  });
}

/**
 * The column span the backoffice gives a block in a container of `layoutColumns` columns: the
 * closest of the block type's columnSpanOptions that fits (ties go to the smaller), or the
 * full container width when no option fits or none are configured.
 * Mirrors the backoffice's block-grid-entry context (#calcColumnSpan / closestColumnSpanOption).
 */
export function fitColumnSpan(
  columnSpan: number | undefined,
  columnSpanOptions: Array<{ columnSpan: number }> | undefined,
  layoutColumns: number
): number {
  const options = (columnSpanOptions ?? [])
    .map(o => o.columnSpan)
    .filter(span => span <= layoutColumns)
    .sort((a, b) => a - b);
  if (options.length === 0) {
    return layoutColumns;
  }
  const current = columnSpan ?? layoutColumns;
  return options.reduce((best, span) => {
    const bestDiff = Math.abs(best - current);
    const diff = Math.abs(span - current);
    return diff < bestDiff || (diff === bestDiff && span < best) ? span : best;
  });
}

/**
 * The row span the backoffice gives a block: clamped to the block type's rowMinSpan..rowMaxSpan
 * (each defaulting to 1).
 */
export function fitRowSpan(rowSpan: number | undefined, blockConfig: BlockTypeConfiguration): number {
  const min = blockConfig.rowMinSpan ?? 1;
  const max = blockConfig.rowMaxSpan ?? 1;
  return Math.max(min, Math.min(rowSpan ?? 1, max));
}

/**
 * Checks an area can take one more block of the given type: the area's own maxAllowed, and the
 * maxAllowed of every specifiedAllowance rule the block type falls under.
 *
 * @returns null if it can, otherwise the reason it can't.
 */
function checkAreaCapacity(
  area: BlockGridAreaConfiguration,
  areaItems: BlockLayoutItem[],
  blockConfig: BlockTypeConfiguration,
  grid: GridMoveOptions
): string | null {
  const areaLabel = `'${area.alias ?? area.key}'`;
  if (area.maxAllowed != null && areaItems.length >= area.maxAllowed) {
    return `Area ${areaLabel} allows at most ${area.maxAllowed} block(s) and already has ${areaItems.length}`;
  }
  const groupOf = (contentTypeKey: string | undefined) =>
    contentTypeKey ? findBlockTypeConfiguration(grid.blockConfigs, contentTypeKey)?.groupKey ?? null : null;
  for (const rule of area.specifiedAllowance ?? []) {
    if (!rule.maxAllowed || rule.maxAllowed <= 0) {
      continue;
    }
    const matches = (contentTypeKey: string | undefined): boolean =>
      rule.elementTypeKey
        ? contentTypeKey === rule.elementTypeKey
        : !!rule.groupKey && groupOf(contentTypeKey) === rule.groupKey;
    if (!matches(blockConfig.contentElementTypeKey)) {
      continue;
    }
    const count = areaItems.filter(i => matches(grid.contentTypeKeyOf(i.contentKey))).length;
    if (count >= rule.maxAllowed) {
      const what = rule.elementTypeKey ? `element type '${rule.elementTypeKey}'` : `block group '${rule.groupKey}'`;
      return `Area ${areaLabel} allows at most ${rule.maxAllowed} block(s) of ${what} and already has ${count}`;
    }
  }
  return null;
}

/**
 * Moves a BlockGrid block's layout entry into another container: a named area of another block,
 * or the property root. The entry travels whole (contentKey, settingsKey, nested areas), so
 * contentData/settingsData/expose are untouched. Its columnSpan/rowSpan are fitted to the
 * destination the way the backoffice does on drop (see fitColumnSpan/fitRowSpan).
 *
 * When the destination is the block's own container this is a plain reorder (moveLayoutBlock).
 *
 * Refuses: an unknown parent block or area; a move into the block's own area or a descendant's;
 * a block type not allowed in the destination (allowAtRoot / allowInAreas / specifiedAllowance);
 * a destination already at its maxAllowed (the area's, a specifiedAllowance rule's, or the
 * root's validationLimit); and a relativeToContentKey outside the destination. Leaving the
 * source area below its minAllowed is allowed, as in the backoffice (it is reported by
 * content validation, not prevented).
 */
export function moveGridBlockToContainer(
  layoutItems: BlockLayoutItem[],
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string,
  grid: GridMoveOptions
): BlockMoveResult {
  const destination = parseDestination(target);
  const location = findLayoutLocation(layoutItems, contentKey);
  if (!location) {
    throw blockNotFoundError(contentKey, propertyKey, collectAllLayoutKeys(layoutItems));
  }
  const movedEntry = location.entry;

  // --- Resolve the destination container
  let destParent: BlockLayoutItem | undefined;
  let destAreaConfig: BlockGridAreaConfiguration | undefined;
  if (destination) {
    const parentLocation = findLayoutLocation(layoutItems, destination.parentContentKey);
    if (!parentLocation) {
      throw new ToolValidationError({
        title: "Parent block not found",
        detail: `No block with contentKey '${destination.parentContentKey}' exists in property '${propertyKey}'`,
        extensions: { availableContentKeys: collectAllLayoutKeys(layoutItems) }
      });
    }
    if (findLayoutLocation([movedEntry], destination.parentContentKey)) {
      throw new ToolValidationError({
        title: "Cannot move a block into itself",
        detail: `Block '${destination.parentContentKey}' is block '${contentKey}' or nested inside it; a block can't be moved into its own area or a descendant's area`
      });
    }
    destParent = parentLocation.entry;
    const parentContentTypeKey = grid.contentTypeKeyOf(destParent.contentKey);
    destAreaConfig = parentContentTypeKey
      ? findAreaConfiguration(grid.blockConfigs, parentContentTypeKey, destination.areaKey)
      : undefined;
    if (!destAreaConfig) {
      throw new ToolValidationError({
        title: "Area not found",
        detail: `Area '${destination.areaKey}' is not configured for block '${destParent.contentKey}' (block type '${parentContentTypeKey ?? "unknown"}')`,
        extensions: {
          availableAreas: (parentContentTypeKey ? findBlockTypeConfiguration(grid.blockConfigs, parentContentTypeKey)?.areas ?? [] : [])
            .map(a => ({ key: a.key, alias: a.alias ?? null }))
        }
      });
    }
  }

  const sameContainer = destParent
    ? location.parent === destParent && location.areaKey === destAreaConfig!.key
    : !location.parent;
  if (sameContainer) {
    return moveLayoutBlock(layoutItems, contentKey, target, propertyKey);
  }

  const existingArea = destParent?.areas?.find(a => a.key === destAreaConfig!.key);
  const destItems: BlockLayoutItem[] = destParent
    ? (Array.isArray(existingArea?.items) ? existingArea.items : [])
    : layoutItems;
  const destLabel = destParent
    ? `area '${destAreaConfig!.alias ?? destAreaConfig!.key}' of block '${destParent.contentKey}'`
    : "the root of the property";

  // --- The relative block must be in the destination
  let insertAt: number;
  if (target.position === "before" || target.position === "after") {
    const relativeKey = target.relativeToContentKey;
    const index = destItems.findIndex(i => i.contentKey === relativeKey || (i.key !== undefined && i.key === relativeKey));
    if (index === -1) {
      const relativeLocation = findLayoutLocation(layoutItems, relativeKey);
      throw new ToolValidationError({
        title: relativeLocation ? "Relative block not in destination" : "Relative block not found",
        detail: relativeLocation
          ? `Block '${relativeKey}' is in ${describeContainer(relativeLocation)}, not in the destination, ${destLabel}`
          : `No block with contentKey '${relativeKey}' exists in property '${propertyKey}'`,
        extensions: { blocksInDestination: destItems.map(i => i.contentKey) }
      });
    }
    insertAt = target.position === "before" ? index : index + 1;
  } else {
    insertAt = target.position === "first" ? 0 : destItems.length;
  }

  // --- The block's type must be allowed in the destination, and the destination not be full
  const contentTypeKey = grid.contentTypeKeyOf(movedEntry.contentKey);
  const blockConfig = contentTypeKey ? findBlockTypeConfiguration(grid.blockConfigs, contentTypeKey) : undefined;
  if (!blockConfig) {
    throw new ToolValidationError({
      title: "Block type not configured",
      detail: `Block '${contentKey}' has element type '${contentTypeKey ?? "unknown"}', which is not configured as a block on property '${propertyKey}'`
    });
  }
  let layoutColumns: number | undefined;
  if (destAreaConfig) {
    const notAllowed = checkAllowedInArea(blockConfig, destAreaConfig);
    if (notAllowed) {
      throw new ToolValidationError({ title: "Element type not allowed in area", detail: notAllowed });
    }
    const full = checkAreaCapacity(destAreaConfig, destItems, blockConfig, grid);
    if (full) {
      throw new ToolValidationError({ title: "Area is full", detail: full });
    }
    layoutColumns = destAreaConfig.columnSpan;
  } else {
    if (blockConfig.allowAtRoot === false) {
      throw new ToolValidationError({
        title: "Element type not allowed at root",
        detail: `Element type '${blockConfig.contentElementTypeKey}' is not allowed at the root of this BlockGrid`
      });
    }
    if (grid.rootMaxAllowed != null && destItems.length >= grid.rootMaxAllowed) {
      throw new ToolValidationError({
        title: "Property is full",
        detail: `The root of property '${propertyKey}' allows at most ${grid.rootMaxAllowed} block(s) and already has ${destItems.length}`
      });
    }
    layoutColumns = grid.gridColumns;
  }

  // --- Move the layout entry, fitting its spans to the destination
  location.items.splice(location.index, 1);
  if (layoutColumns) {
    movedEntry.columnSpan = fitColumnSpan(movedEntry.columnSpan, blockConfig.columnSpanOptions, layoutColumns);
  }
  movedEntry.rowSpan = fitRowSpan(movedEntry.rowSpan, blockConfig);
  destItems.splice(insertAt, 0, movedEntry);
  if (destParent) {
    if (existingArea) {
      existingArea.items = destItems;
    } else {
      destParent.areas = [...(Array.isArray(destParent.areas) ? destParent.areas : []), { key: destAreaConfig!.key, items: destItems }];
    }
  }

  return {
    moved: true,
    blockOrder: destItems.map(i => i.contentKey),
    parentContentKey: destParent?.contentKey ?? null,
    areaKey: destAreaConfig?.key ?? null
  };
}

/**
 * Moves a block within a resolved block property, dispatching on the editor kind.
 *
 * Without a destination in `target` the block is reordered within its own container. With one
 * (BlockGrid only; both null means the property root, which for BlockList/RichText is the only
 * container) it moves to that container, and `grid` must be given.
 *
 * @throws ToolValidationError ("Ambiguous block key") when the block's key, the relative
 *   block's key or the destination parent's key matches more than one block anywhere in the property.
 */
export function moveBlock(
  context: Pick<BlockPropertyContext, "kind" | "propertyValue" | "container">,
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string,
  grid?: GridMoveOptions
): BlockMoveResult {
  // Refuse keys that match more than one block anywhere in the property (nested blocks included),
  // rather than moving whichever duplicate is found first.
  const discovered = discoverAllBlockArrays(context.propertyValue, `property(${propertyKey})`);
  assertUnambiguousBlockKey(discovered, contentKey, "layout", propertyKey);
  if (target.position === "before" || target.position === "after") {
    assertUnambiguousBlockKey(discovered, target.relativeToContentKey, "layout", propertyKey);
  }
  if (target.parentContentKey) {
    assertUnambiguousBlockKey(discovered, target.parentContentKey, "layout", propertyKey);
  }

  const kind: BlockEditorKind = context.kind;
  if (hasDestination(target)) {
    const destination = parseDestination(target);
    if (kind === "BlockGrid") {
      if (!grid) {
        throw new Error("moveBlock: grid options are required to move a BlockGrid block to another container");
      }
      return moveGridBlockToContainer(context.container.layoutItems, contentKey, target, propertyKey, grid);
    }
    if (destination) {
      throw new ToolValidationError({
        title: "Areas not supported",
        detail: `parentContentKey/areaKey only apply to BlockGrid properties; '${propertyKey}' is a ${kind} property, whose only container is the root`
      });
    }
  }
  if (kind === "RichText") {
    return moveRichTextBlock(context.propertyValue, context.container.layoutItems, contentKey, target, propertyKey);
  }
  return moveLayoutBlock(context.container.layoutItems, contentKey, target, propertyKey);
}
