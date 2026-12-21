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
  type BlockEditorValue,
  type BlockLayoutItem,
  type LayoutLocation
} from "./block-builder.js";
import { assertUnambiguousBlockKey, discoverAllBlockArrays } from "./block-discovery.js";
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
 * Moves a block within a resolved block property, dispatching on the editor kind.
 *
 * @throws ToolValidationError ("Ambiguous block key") when the block's key, or the relative
 *   block's key, matches more than one block anywhere in the property.
 */
export function moveBlock(
  context: Pick<BlockPropertyContext, "kind" | "propertyValue" | "container">,
  contentKey: string,
  target: BlockMoveTarget,
  propertyKey: string
): BlockMoveResult {
  // Refuse keys that match more than one block anywhere in the property (nested blocks included),
  // rather than moving whichever duplicate is found first.
  const discovered = discoverAllBlockArrays(context.propertyValue, `property(${propertyKey})`);
  assertUnambiguousBlockKey(discovered, contentKey, "layout", propertyKey);
  if (target.position === "before" || target.position === "after") {
    assertUnambiguousBlockKey(discovered, target.relativeToContentKey, "layout", propertyKey);
  }

  const kind: BlockEditorKind = context.kind;
  if (kind === "RichText") {
    return moveRichTextBlock(context.propertyValue, context.container.layoutItems, contentKey, target, propertyKey);
  }
  return moveLayoutBlock(context.container.layoutItems, contentKey, target, propertyKey);
}
