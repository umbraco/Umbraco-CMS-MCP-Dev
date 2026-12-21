import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoDocumentPermissions } from "../constants.js";
import { getPropertyKey } from "./helpers/property-matching.js";
import { loadDocumentBlockContext, saveDocumentValues } from "./helpers/document-block-context.js";
import { moveBlock, type BlockMoveTarget } from "./helpers/block-move.js";
import {
  type ToolDefinition,
  createToolResult,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

export const blockMoveTargetSchema = z.discriminatedUnion("position", [
  z.object({
    position: z.enum(["first", "last"]).describe("Move to the start or end of the block's container"),
  }),
  z.object({
    position: z.enum(["before", "after"]).describe("Move directly before or after another block"),
    relativeToContentKey: z.guid().describe("contentKey of the block to move next to; must be in the same container"),
  }),
]).describe("Where to move the block");

export const moveBlockOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  contentKey: z.string().guid(),
  moved: z.boolean().describe("False when the block was already at the requested position and nothing was saved"),
  blockOrder: z.array(z.string().guid()).describe("contentKeys of the block's container, in their new order"),
  parentContentKey: z.string().guid().nullable().describe("BlockGrid only: the block owning the area the block was moved within; null for the property root"),
  areaKey: z.string().guid().nullable().describe("BlockGrid only: the area the block was moved within; null for the property root"),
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
  description: `Reorders one block within a document's BlockList, BlockGrid, or RichText property.

  - BlockList: moves the block's layout entry; its settings stay paired with it.
  - BlockGrid: moves the block within its own container (the root, or one area), keeping its
    columnSpan/rowSpan and nested areas. Moving between areas, or into or out of an area, is not
    supported; a relativeToContentKey in another container is refused.
  - RichText: moves the block's <umb-rte-block> element in the markup (before/after another
    block's element, or to the start/end of the markup); the markup alone sets the block order.
    A block-level block can't be placed next to an inline block that sits inside a paragraph of
    text; an inline block moved to block level gets its own paragraph.

  Moving a block to where it already is changes nothing and succeeds (moved: false).
  A contentKey (or relativeToContentKey) that matches more than one block anywhere in the
  property (nested blocks included) is refused with an "Ambiguous block key" error listing each
  match's location; nothing is moved.
  Returns the container's new block order. The document is saved, not published.

  Examples:
  - { documentId: "...", propertyAlias: "mainContent", contentKey: "...", target: { position: "first" } }
  - { documentId: "...", propertyAlias: "mainContent", contentKey: "...", target: { position: "before", relativeToContentKey: "..." } }`,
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

    const result = moveBlock(ctx, model.contentKey, model.target, propertyKey);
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
