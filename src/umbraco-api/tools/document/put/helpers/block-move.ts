/**
 * Pure helper functions for reordering a block within a BlockList, BlockGrid, or RichText
 * property value. Used by move-document-block and move-element-block. Nothing in here calls
 * the Management API; everything mutates the given (already loaded) property value in place.
 */

import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import {
  findLayoutLocation,
  findRteBlockElement,
  type BlockEditorKind,
  type BlockLayoutItem,
  type LayoutLocation
} from "./block-builder.js";
import type { BlockPropertyContext } from "./document-block-context.js";

export type BlockMoveTarget =
  | { position: "first" | "last" }
  | { position: "before" | "after"; relativeToContentKey: string };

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
          detail: `Block '${relativeKey}' is in ${describeContainer(relativeLocation)}, but block '${contentKey}' is in ${describeContainer(location)}. Blocks can only be moved within their own container; moving between BlockGrid areas, or into or out of an area, is not supported.`,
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
 * Finds the span a block occupies in RichText markup: its element, widened to include a
 * paragraph that wraps only that element (as an inline block's does).
 */
function findRteBlockUnit(markup: string, contentKey: string): { start: number; end: number; inline: boolean; wrapped: boolean } | null {
  const found = findRteBlockElement(markup, contentKey);
  if (!found) {
    return null;
  }
  let { start, end } = found;
  const inline = /^<umb-rte-block-inline\b/i.test(markup.slice(start));
  const openingParagraph = /<p\b[^>]*>\s*$/i.exec(markup.slice(0, start));
  const closingParagraph = /^\s*<\/p>/i.exec(markup.slice(end));
  const wrapped = Boolean(openingParagraph && closingParagraph);
  if (openingParagraph && closingParagraph) {
    start -= openingParagraph[0].length;
    end += closingParagraph[0].length;
  }
  return { start, end, inline, wrapped };
}

/**
 * Moves a RichText block by relocating its <umb-rte-block> element in the markup (before/after
 * the relative block's element, or to the very start/end of the markup), then reorders the
 * layout to match the new markup order. A paragraph wrapping only the block moves with it; an
 * inline block moved to the start/end on its own is wrapped in a paragraph.
 *
 * @throws ToolValidationError for an unknown block or relative block.
 */
export function moveRichTextBlock(
  rteValue: Record<string, any>,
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
      const standalone = unit.inline && !unit.wrapped ? `<p>${blockMarkup}</p>` : blockMarkup;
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
      const at = target.position === "before" ? relativeUnit.start : relativeUnit.end;
      newMarkup = remaining.slice(0, at) + blockMarkup + remaining.slice(at);
    }
    rteValue.markup = newMarkup;
  }

  const newOrder = getRteMarkupBlockOrder(rteValue.markup ?? "");
  const layoutChanged = syncLayoutToOrder(layoutItems, newOrder);

  return {
    moved: !alreadyInPlace || layoutChanged,
    blockOrder: newOrder,
    parentContentKey: null,
    areaKey: null
  };
}

/**
 * Reorders layout items in place to follow `order`. Items whose key isn't in `order` keep their
 * relative order after the ordered ones.
 *
 * @returns true if the layout order changed.
 */
export function syncLayoutToOrder(layoutItems: BlockLayoutItem[], order: string[]): boolean {
  const rank = new Map(order.map((k, i) => [k, i]));
  const before = layoutItems.map(i => i.contentKey);
  const sorted = layoutItems
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ra = rank.get(a.item.contentKey) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.item.contentKey) ?? Number.MAX_SAFE_INTEGER;
      return ra !== rb ? ra - rb : a.index - b.index;
    })
    .map(e => e.item);
  layoutItems.splice(0, layoutItems.length, ...sorted);
  return !sameOrder(before, layoutItems.map(i => i.contentKey));
}

/**
 * Moves a block within a resolved block property, dispatching on the editor kind.
 */
export function moveBlock(
  context: Pick<BlockPropertyContext, "kind" | "propertyValue" | "container">,
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string
): BlockMoveResult {
  const kind: BlockEditorKind = context.kind;
  if (kind === "RichText") {
    return moveRichTextBlock(context.propertyValue, context.container.layoutItems, contentKey, target, propertyKey);
  }
  return moveLayoutBlock(context.container.layoutItems, contentKey, target, propertyKey);
}
