import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoDocumentPermissions } from "../constants.js";
import { getPropertyKey } from "./helpers/property-matching.js";
import { loadDocumentBlockContext, resolveGridMoveOptions, saveDocumentValues } from "./helpers/document-block-context.js";
import { moveBlock, type BlockMoveTarget } from "./helpers/block-move.js";
import {
  type ToolDefinition,
  createToolResult,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

const destinationFields = {
  parentContentKey: z.guid().nullable().optional()
    .describe("BlockGrid only: contentKey of the block whose area to move into (with areaKey). Omit both to stay in the block's own container; set both to null to move to the property root"),
  areaKey: z.guid().nullable().optional()
    .describe("BlockGrid only: key of the area of parentContentKey to move into (with parentContentKey); null with parentContentKey null for the property root"),
};

export const blockMoveTargetSchema = z.discriminatedUnion("position", [
  z.object({
    position: z.enum(["first", "last"]).describe("Move to the start or end of the container"),
    ...destinationFields,
  }),
  z.object({
    position: z.enum(["before", "after"]).describe("Move directly before or after another block"),
    relativeToContentKey: z.guid().describe("contentKey of the block to move next to; must be in the block's own container, or in the destination container when one is given"),
    ...destinationFields,
  }),
]).describe("Where to move the block");

export const moveBlockOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  contentKey: z.string().guid(),
  moved: z.boolean().describe("False when the block was already at the requested position and nothing was saved"),
  blockOrder: z.array(z.string().guid()).describe("contentKeys of the container the block is now in, in their new order"),
  parentContentKey: z.string().guid().nullable().describe("BlockGrid only: the block owning the area the block is now in; null for the property root"),
  areaKey: z.string().guid().nullable().describe("BlockGrid only: the area the block is now in; null for the property root"),
});

export type MoveBlockOutput = z.infer<typeof moveBlockOutputSchema>;

const moveDocumentBlockSchema = {
  documentId: z.guid().describe("The document containing the block"),
  propertyAlias: z.string().min(1).describe("Document property alias of the BlockList, BlockGrid, or RichText property"),
  culture: z.string().nullish().describe("Culture, only for culture-variant document properties"),
  segment: z.string().nullish().describe("Segment, only for segment-variant document properties"),
  contentKey: z.guid().describe("contentKey of the block to move"),
  target: blockMoveTargetSchema,
};

type MoveDocumentBlockModel = {
  documentId: string;
  propertyAlias: string;
  culture?: string | null;
  segment?: string | null;
  contentKey: string;
  target: BlockMoveTarget;
};

const MoveDocumentBlockTool = {
  name: "move-document-block",
  description: `Moves one block within a document's BlockList, BlockGrid, or RichText property.

  - BlockList: moves the block's layout entry; its settings stay paired with it.
  - BlockGrid: by default moves the block within its own container (the root, or one area).
    To move it into another container, also give target.parentContentKey + target.areaKey (an
    area of any block, including another block's area), or both null for the property root.
    The block keeps its contentKey, settings and nested blocks. Refused when the area doesn't
    exist on the parent's block type, the block's type isn't allowed there (allowAtRoot,
    allowInAreas, the area's specifiedAllowance), the destination is at its maxAllowed, or the
    destination is the block itself or one of its descendants. columnSpan/rowSpan are fitted to
    the destination as the backoffice does (closest allowed columnSpan option that fits). Leaving
    the source area under its minAllowed is allowed, as in the backoffice.
  - RichText: moves the block's <umb-rte-block> element in the markup (before/after another
    block's element, or to the start/end of the markup); the markup alone sets the block order.
    A block-level block can't be placed next to an inline block that sits inside a paragraph of
    text; an inline block moved to block level gets its own paragraph.

  Moving a block to where it already is changes nothing and succeeds (moved: false).
  A contentKey (or relativeToContentKey, or parentContentKey) that matches more than one block anywhere in the
  property (nested blocks included) is refused with an "Ambiguous block key" error listing each
  match's location; nothing is moved.
  Returns the destination container's new block order. The document is saved, not published.

  Examples:
  - { documentId: "...", propertyAlias: "mainContent", contentKey: "...", target: { position: "first" } }
  - { documentId: "...", propertyAlias: "mainContent", contentKey: "...", target: { position: "before", relativeToContentKey: "..." } }
  - { documentId: "...", propertyAlias: "grid", contentKey: "...", target: { position: "last", parentContentKey: "...", areaKey: "..." } }
  - { documentId: "...", propertyAlias: "grid", contentKey: "...", target: { position: "first", parentContentKey: null, areaKey: null } }`,
  inputSchema: moveDocumentBlockSchema,
  outputSchema: moveBlockOutputSchema.shape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoDocumentPermissions.Update),
  handler: (async (model: MoveDocumentBlockModel) => {
    const ctx = await loadDocumentBlockContext(model);
    const propertyKey = getPropertyKey(model.propertyAlias, model.culture, model.segment);

    const grid = await resolveGridMoveOptions(ctx, model.target);
    const result = moveBlock(ctx, model.contentKey, model.target, propertyKey, grid);
    if (result.moved) {
      await saveDocumentValues(model.documentId, ctx.document);
    }

    return createToolResult({
      success: true,
      message: result.moved
        ? `Moved block '${model.contentKey}' in ${ctx.kind} property '${propertyKey}'`
        : `Block '${model.contentKey}' is already at the requested position in ${ctx.kind} property '${propertyKey}'; nothing changed`,
      contentKey: model.contentKey,
      ...result,
    });
  }),
} satisfies ToolDefinition<typeof moveDocumentBlockSchema, typeof moveBlockOutputSchema.shape>;

export default withStandardDecorators(MoveDocumentBlockTool);
