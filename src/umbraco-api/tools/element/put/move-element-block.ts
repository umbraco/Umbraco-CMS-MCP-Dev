import { UmbracoManagementClient } from "@umb-management-client";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import type {
  ElementValueModel,
  ElementVariantRequestModel,
  UpdateElementRequestModel
} from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
import { getPropertyKey } from "../../document/put/helpers/property-matching.js";
import { resolveBlockPropertyContext, resolveGridMoveOptions } from "../../document/put/helpers/document-block-context.js";
import { moveBlock, type BlockMoveTarget } from "../../document/put/helpers/block-move.js";
import { blockMoveTargetSchema, moveBlockOutputSchema } from "../../document/put/move-document-block.js";
import {
  type ToolDefinition,
  createToolResult,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

export const moveElementBlockOutputSchema = moveBlockOutputSchema;

const moveElementBlockSchema = {
  elementId: z.guid().describe("The Library element containing the block"),
  propertyAlias: z.string().min(1).describe("Element property alias of the BlockList, BlockGrid, or RichText property"),
  culture: z.string().nullish().describe("Culture, only for culture-variant element properties"),
  segment: z.string().nullish().describe("Segment, only for segment-variant element properties"),
  contentKey: z.guid().describe("contentKey of the block to move"),
  target: blockMoveTargetSchema,
};

type MoveElementBlockModel = {
  elementId: string;
  propertyAlias: string;
  culture?: string | null;
  segment?: string | null;
  contentKey: string;
  target: BlockMoveTarget;
};

const MoveElementBlockTool = {
  name: "move-element-block",
  description: `Moves one block within a Library element's BlockList, BlockGrid, or RichText property.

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
  Returns the destination container's new block order. The element is saved, not published.

  Examples:
  - { elementId: "...", propertyAlias: "blocks", contentKey: "...", target: { position: "last" } }
  - { elementId: "...", propertyAlias: "blocks", contentKey: "...", target: { position: "after", relativeToContentKey: "..." } }
  - { elementId: "...", propertyAlias: "grid", contentKey: "...", target: { position: "first", parentContentKey: "...", areaKey: "..." } }
  - { elementId: "...", propertyAlias: "grid", contentKey: "...", target: { position: "last", parentContentKey: null, areaKey: null } }`,
  inputSchema: moveElementBlockSchema,
  outputSchema: moveElementBlockOutputSchema.shape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Update),
  handler: (async (model: MoveElementBlockModel) => {
    const client = UmbracoManagementClient.getClient();
    const element = await client.getElementById(model.elementId);
    const ctx = await resolveBlockPropertyContext(
      { values: element.values, contentTypeId: element.documentType.id, ownerLabel: "element" },
      model
    );
    const propertyKey = getPropertyKey(model.propertyAlias, model.culture, model.segment);

    const grid = resolveGridMoveOptions(ctx, model.target);
    const result = moveBlock(ctx, model.contentKey, model.target, propertyKey, grid);
    if (result.moved) {
      const values: ElementValueModel[] = element.values.map(v => ({
        alias: v.alias,
        culture: v.culture,
        segment: v.segment,
        value: v.value
      }));
      const variants: ElementVariantRequestModel[] = element.variants.map(v => ({
        culture: v.culture,
        segment: v.segment,
        name: v.name
      }));
      const payload: UpdateElementRequestModel = { values, variants };
      await client.putElementById(model.elementId, payload);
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
} satisfies ToolDefinition<typeof moveElementBlockSchema, typeof moveElementBlockOutputSchema.shape>;

export default withStandardDecorators(MoveElementBlockTool);
