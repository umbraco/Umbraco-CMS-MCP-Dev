import { UmbracoManagementClient } from "@umb-management-client";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
import type {
  ElementValueModel,
  ElementVariantRequestModel,
  UpdateElementRequestModel
} from "@/umbraco-api/schemas/index.js";
import {
  getAllDocumentTypeProperties,
  validateCultureSegment,
  type ResolvedProperty
} from "../../document/put/helpers/document-type-properties-resolver.js";
import { matchesProperty, getPropertyKey } from "../../document/put/helpers/property-matching.js";
import {
  assertUnambiguousBlockKey,
  discoverAllBlockArrays,
  findBlockByKey,
  findExternalLayoutReference,
  type BlockDataItem
} from "../../document/put/helpers/block-discovery.js";
import {
  type ToolDefinition,
  createToolResult,
  ToolValidationError,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

// Output schema for successful responses
const blockUpdateResultSchema = z.object({
  success: z.boolean(),
  contentKey: z.string().guid(),
  message: z.string(),
  updatedCount: z.number().optional(),
  addedCount: z.number().optional(),
  warnings: z.array(z.string()).optional(),
  errors: z.array(z.string()).optional(),
});

export const updateElementBlockPropertyOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  results: z.array(blockUpdateResultSchema),
});

// Schema definitions
const blockPropertyUpdateSchema = z.object({
  alias: z.string().min(1).describe("The property alias within the block to update"),
  value: z.any().nullish().describe("The new value for the property"),
  culture: z.string().nullish().describe("Optional culture code for variant block properties"),
  segment: z.string().nullish().describe("Optional segment identifier for variant block properties"),
});

const blockUpdateSchema = z.object({
  contentKey: z.guid().describe("The unique key (UUID) identifying the block"),
  blockType: z.enum(["content", "settings"]).describe("'content' for contentData, 'settings' for settingsData"),
  properties: z.array(blockPropertyUpdateSchema).min(1).describe("Properties to update within this block"),
});

const updateElementBlockPropertySchema = {
  elementId: z.guid().describe("The element containing the block"),
  propertyAlias: z.string().min(1).describe("Element property alias containing BlockList/BlockGrid"),
  culture: z.string().nullish().describe("Optional culture for variant element properties"),
  segment: z.string().nullish().describe("Optional segment for variant element properties"),
  updates: z.array(blockUpdateSchema).min(1).describe("Array of block updates"),
};

type UpdateElementBlockPropertyModel = {
  elementId: string;
  propertyAlias: string;
  culture?: string | null;
  segment?: string | null;
  updates: Array<{
    contentKey: string;
    blockType: "content" | "settings";
    properties: Array<{
      alias: string;
      value?: unknown;
      culture?: string | null;
      segment?: string | null;
    }>;
  }>;
};

const UpdateElementBlockPropertyTool = {
  name: "update-element-block-property",
  description: `Updates or adds property values within BlockList, BlockGrid, or RichText block content on an element.

  This tool enables targeted updates to individual block properties without sending the entire JSON payload.
  You can update existing properties, add new properties, or do both in a single call.
  It automatically handles deep traversal of nested block structures (e.g., RichText blocks containing nested blocks).

  Key features:
  - Update existing properties or add new ones to blocks
  - Property must exist on the Element Type (including compositions)
  - Support for both content and settings blocks
  - Batch updates to multiple blocks in a single call
  - Deep traversal of nested block structures
  - A contentKey (or settings key) that matches more than one block anywhere in the property is
    refused with an "Ambiguous block key" error listing each match's location; nothing is changed
  - Full i18n support with culture and segment parameters
  - Culture/segment requirements validated against property variance flags

  Example usage:
  - Update a block property: { elementId: "...", propertyAlias: "mainContent", updates: [{ contentKey: "block-uuid", blockType: "content", properties: [{ alias: "title", value: "New Title" }] }] }
  - Add a new property to block: { elementId: "...", propertyAlias: "mainContent", updates: [{ contentKey: "block-uuid", blockType: "content", properties: [{ alias: "newProp", value: "Value" }] }] }
  - Update with culture: { elementId: "...", propertyAlias: "mainContent", culture: "es-ES", updates: [...] }
  - Batch update multiple blocks: { elementId: "...", propertyAlias: "mainContent", updates: [{ contentKey: "uuid1", ... }, { contentKey: "uuid2", ... }] }`,
  inputSchema: updateElementBlockPropertySchema,
  outputSchema: updateElementBlockPropertyOutputSchema.shape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Update),
  handler: (async (model: UpdateElementBlockPropertyModel) => {
    const client = UmbracoManagementClient.getClient();

    // Step 1: Fetch the current element
    const currentElement = await client.getElementById(model.elementId);

    // Step 2: Find the property containing the block structure
    const elementProperty = currentElement.values.find(v =>
      matchesProperty(v, model.propertyAlias, model.culture, model.segment)
    );

    if (!elementProperty) {
      const availableAliases = currentElement.values.map(v => ({
        alias: v.alias,
        culture: v.culture ?? null,
        segment: v.segment ?? null,
        editorAlias: v.editorAlias
      }));

      throw new ToolValidationError({
        title: "Property not found",
        detail: `Property '${getPropertyKey(model.propertyAlias, model.culture, model.segment)}' does not exist on this element`,
        extensions: {
          availableProperties: availableAliases
        }
      });
    }

    // Step 3: Discover all block arrays via deep traversal
    const discoveredArrays = discoverAllBlockArrays(elementProperty.value, `property(${model.propertyAlias})`);

    if (discoveredArrays.length === 0) {
      throw new ToolValidationError({
        title: "No block structure found",
        detail: `Property '${model.propertyAlias}' does not contain a BlockList, BlockGrid, or RichText block structure`,
        extensions: {
          propertyValue: elementProperty.value
        }
      });
    }

    // Refuse, before changing anything, a key that matches more than one block anywhere in the
    // property (e.g. a copied block that kept its nested blocks' keys): updating "the" block would
    // silently edit whichever one is found first.
    const propertyKey = getPropertyKey(model.propertyAlias, model.culture, model.segment);
    for (const update of model.updates) {
      assertUnambiguousBlockKey(discoveredArrays, update.contentKey, update.blockType, propertyKey);
    }

    // Step 4: Process updates
    const results: Array<{
      success: boolean;
      contentKey: string;
      message: string;
      updatedCount?: number;
      addedCount?: number;
      warnings?: string[];
      errors?: string[];
    }> = [];
    const notFoundBlocks: Array<{ contentKey: string; blockType: string }> = [];

    // Cache for Element Type properties (lazy-loaded per contentTypeKey)
    const elementTypePropertiesCache = new Map<string, ResolvedProperty[]>();
    const getElementTypeProperties = async (contentTypeKey: string): Promise<ResolvedProperty[]> => {
      if (!elementTypePropertiesCache.has(contentTypeKey)) {
        try {
          const properties = await getAllDocumentTypeProperties(contentTypeKey);
          elementTypePropertiesCache.set(contentTypeKey, properties);
        } catch (error) {
          console.error(`Failed to fetch Element Type properties for ${contentTypeKey}:`, error);
          elementTypePropertiesCache.set(contentTypeKey, []);
        }
      }
      return elementTypePropertiesCache.get(contentTypeKey)!;
    };

    for (const update of model.updates) {
      const foundBlock = findBlockByKey(discoveredArrays, update.contentKey, update.blockType);

      if (!foundBlock) {
        // A Library (external) block has no local contentData: its content lives in the Element.
        const external = update.blockType === "content"
          ? findExternalLayoutReference(discoveredArrays, update.contentKey)
          : null;
        if (external) {
          results.push({
            success: false,
            contentKey: update.contentKey,
            message: `Block '${update.contentKey}' references Library Element '${external.contentKey}'; its content is stored in the Element, not this block. Update the Element with update-element-properties (id '${external.contentKey}') — the change applies everywhere the Element is used.`
          });
          continue;
        }
        notFoundBlocks.push({ contentKey: update.contentKey, blockType: update.blockType });
        results.push({
          success: false,
          contentKey: update.contentKey,
          message: `Block with contentKey '${update.contentKey}' not found in ${update.blockType}Data`
        });
        continue;
      }

      // Process properties within the block
      const warnings: string[] = [];
      const errors: string[] = [];
      let updatedCount = 0;
      let addedCount = 0;

      // Load Element Type properties for alias validation
      const elementTypeProperties = await getElementTypeProperties(foundBlock.block.contentTypeKey);

      for (const propUpdate of update.properties) {
        const blockProperty = foundBlock.block.values.find(v =>
          matchesProperty(v, propUpdate.alias, propUpdate.culture, propUpdate.segment)
        );

        if (blockProperty) {
          // Property exists - update it
          blockProperty.value = propUpdate.value;
          updatedCount++;
        } else {
          // Property doesn't exist on block - check if it's valid on Element Type
          const propertyDef = elementTypeProperties.find(p => p.alias === propUpdate.alias);

          if (propertyDef) {
            // Property exists on Element Type - validate culture/segment
            const validationError = validateCultureSegment(propUpdate, propertyDef);
            if (validationError) {
              errors.push(validationError);
            } else {
              // Valid new property - add to block's values
              foundBlock.block.values.push({
                alias: propUpdate.alias,
                culture: propUpdate.culture ?? null,
                segment: propUpdate.segment ?? null,
                value: propUpdate.value
              });
              addedCount++;
            }
          } else if (elementTypeProperties.length > 0) {
            // Property doesn't exist on Element Type
            errors.push(
              `Property '${getPropertyKey(propUpdate.alias, propUpdate.culture, propUpdate.segment)}' does not exist on Element Type`
            );
          } else {
            // Couldn't fetch Element Type - fall back to warning
            warnings.push(
              `Property '${getPropertyKey(propUpdate.alias, propUpdate.culture, propUpdate.segment)}' not found in block (could not validate against Element Type)`
            );
          }
        }
      }

      const totalProcessed = updatedCount + addedCount;
      let message: string;
      if (updatedCount > 0 && addedCount > 0) {
        message = `Updated ${updatedCount} and added ${addedCount} properties in block at ${foundBlock.path}`;
      } else if (addedCount > 0) {
        message = `Added ${addedCount} properties in block at ${foundBlock.path}`;
      } else if (updatedCount > 0) {
        message = `Updated ${updatedCount} properties in block at ${foundBlock.path}`;
      } else {
        message = `No properties were processed in block at ${foundBlock.path}`;
      }

      results.push({
        success: totalProcessed > 0 || errors.length === 0,
        contentKey: update.contentKey,
        message,
        updatedCount: updatedCount > 0 ? updatedCount : undefined,
        addedCount: addedCount > 0 ? addedCount : undefined,
        warnings: warnings.length > 0 ? warnings : undefined,
        errors: errors.length > 0 ? errors : undefined
      });
    }

    // If all blocks failed to be found, return detailed error
    if (notFoundBlocks.length === model.updates.length) {
      const allBlocks = discoveredArrays.flatMap(d => [
        ...d.contentData.map((b: BlockDataItem) => ({ key: b.key, type: "content", path: d.path })),
        ...d.settingsData.map((b: BlockDataItem) => ({ key: b.key, type: "settings", path: d.path }))
      ]);

      throw new ToolValidationError({
        title: "Blocks not found",
        detail: "None of the specified blocks were found in the element",
        extensions: {
          notFoundBlocks,
          availableBlocks: allBlocks
        }
      });
    }

    // Step 5: Prepare updated values array (strip editorAlias as it's read-only)
    const updatedValues: ElementValueModel[] = currentElement.values.map(existingValue => ({
      alias: existingValue.alias,
      culture: existingValue.culture,
      segment: existingValue.segment,
      value: existingValue.value
    }));

    // Step 6: Convert variants from response format to request format
    const variants: ElementVariantRequestModel[] = currentElement.variants.map(v => ({
      culture: v.culture,
      name: v.name
    }));

    // Step 7: Build the update payload (elements have no template)
    const updatePayload: UpdateElementRequestModel = {
      values: updatedValues,
      variants: variants,
    };

    // Step 8: Update the element
    await client.putElementById(model.elementId, updatePayload);

    return createToolResult({
      success: true,
      message: `Successfully processed ${model.updates.length} block update(s)`,
      results
    });
  }),
} satisfies ToolDefinition<typeof updateElementBlockPropertySchema, typeof updateElementBlockPropertyOutputSchema.shape>;

export default withStandardDecorators(UpdateElementBlockPropertyTool);
