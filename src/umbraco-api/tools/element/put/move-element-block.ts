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
import { resolveBlockPropertyContext } from "../../document/put/helpers/document-block-context.js";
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
  description: `Reorders one block within a Library element's BlockList, BlockGrid, or RichText property.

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
  Returns the container's new block order. The element is saved, not published.

  Examples:
  - { elementId: "...", propertyAlias: "blocks", contentKey: "...", target: { position: "last" } }
  - { elementId: "...", propertyAlias: "blocks", contentKey: "...", target: { position: "after", relativeToContentKey: "..." } }`,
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

    const result = moveBlock(ctx, model.contentKey, model.target, propertyKey);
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
