import { UmbracoManagementClient } from "@umb-management-client";
import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import type {
  DocumentResponseModel,
  DocumentValueModel,
  DocumentVariantRequestModel,
  UpdateDocumentRequestModel
} from "@/umbraco-api/schemas/index.js";
import {
  getAllDocumentTypeProperties,
  validateCultureSegment,
  type ResolvedProperty
} from "./document-type-properties-resolver.js";
import { matchesProperty, getPropertyKey } from "./property-matching.js";
import { assertUnambiguousBlockKey, discoverAllBlockArrays } from "./block-discovery.js";
import {
  createEmptyBlockValue,
  getBlockEditorKind,
  getBlockTypeConfigurations,
  getTopLevelBlockContainer,
  normaliseRichTextBlockValue,
  type BlockEditorKind,
  type BlockEditorValue,
  type BlockLayoutItem,
  type BlockTypeConfiguration
} from "./block-builder.js";
import { DEFAULT_GRID_COLUMN_SPAN } from "./block-builder.js";
import { hasDestination, type BlockMoveDestination, type GridMoveOptions } from "./block-move.js";

/**
 * A content item's property value entry, as returned for documents and elements.
 */
export interface BlockOwnerValue {
  alias: string;
  culture?: string | null;
  segment?: string | null;
  editorAlias?: string;
  value?: unknown;
}

export interface BlockPropertyContext {
  propertyDefinition: ResolvedProperty;
  kind: BlockEditorKind;
  /** The property value object (mutable; part of the owner's `values`). */
  propertyValue: BlockEditorValue;
  container: NonNullable<ReturnType<typeof getTopLevelBlockContainer>>;
  blockConfigs: BlockTypeConfiguration[];
  /** The data type's raw configuration values (gridColumns, validationLimit, blocks, ...). */
  dataTypeValues: Array<{ alias: string; value?: unknown }>;
}

export interface DocumentBlockContext extends BlockPropertyContext {
  document: DocumentResponseModel;
}

/**
 * Resolves a block property on any content item (document or element) whose values and
 * content type are already loaded: validates the property exists on the content type and the
 * culture/segment matches its variance, checks the data type is a block editor, and returns the
 * property's top-level block container. A missing or empty property value is initialised (and
 * pushed onto `values`) as an empty block value for the editor; a present but malformed block
 * structure is rejected rather than overwritten.
 */
export async function resolveBlockPropertyContext(
  owner: { values: BlockOwnerValue[]; contentTypeId: string; ownerLabel: "document" | "element" },
  model: { propertyAlias: string; culture?: string | null; segment?: string | null }
): Promise<BlockPropertyContext> {
  const client = UmbracoManagementClient.getClient();
  const { values } = owner;

  const contentTypeProperties = await getAllDocumentTypeProperties(owner.contentTypeId);
  const propertyDefinition = contentTypeProperties.find(p => p.alias === model.propertyAlias);
  if (!propertyDefinition) {
    throw new ToolValidationError({
      title: "Property not found",
      detail: `Property '${model.propertyAlias}' does not exist on this ${owner.ownerLabel}'s type`,
      extensions: {
        availableProperties: contentTypeProperties.map(p => p.alias)
      }
    });
  }

  const varianceError = validateCultureSegment(
    { alias: model.propertyAlias, culture: model.culture, segment: model.segment },
    propertyDefinition
  );
  if (varianceError) {
    throw new ToolValidationError({ title: "Invalid culture/segment", detail: varianceError });
  }

  const dataType = await client.getDataTypeById(propertyDefinition.dataTypeId);
  const kind = getBlockEditorKind(dataType.editorAlias);
  if (!kind) {
    throw new ToolValidationError({
      title: "Not a block property",
      detail: `Property '${model.propertyAlias}' uses editor '${dataType.editorAlias}', not a BlockList, BlockGrid, or RichText editor`
    });
  }

  let valueEntry = values.find(v =>
    matchesProperty(v, model.propertyAlias, model.culture, model.segment)
  );
  if (!valueEntry) {
    valueEntry = {
      alias: model.propertyAlias,
      culture: model.culture ?? null,
      segment: model.segment ?? null,
      editorAlias: dataType.editorAlias,
      value: null
    };
    values.push(valueEntry);
  }

  if (valueEntry.value === null || valueEntry.value === undefined || valueEntry.value === "") {
    valueEntry.value = createEmptyBlockValue(kind);
  } else if (kind === "RichText" && typeof valueEntry.value === "object") {
    // Initialises missing fields; throws on present-but-malformed ones rather than overwriting them.
    normaliseRichTextBlockValue(valueEntry.value as Record<string, unknown>);
  }

  // Now an initialised (or caller-supplied) block editor value; getTopLevelBlockContainer verifies its structure.
  const propertyValue = valueEntry.value as BlockEditorValue;
  const container = getTopLevelBlockContainer(propertyValue, kind);
  if (!container) {
    throw new ToolValidationError({
      title: "No block structure found",
      detail: `Property '${getPropertyKey(model.propertyAlias, model.culture, model.segment)}' does not contain a ${kind} block structure`,
      extensions: { propertyValue }
    });
  }

  return {
    propertyDefinition,
    kind,
    propertyValue,
    container,
    blockConfigs: getBlockTypeConfigurations(dataType.values),
    dataTypeValues: dataType.values ?? []
  };
}

/**
 * Refuses keys that identify more than one block (layout entry) anywhere in the property's block
 * tree, nested blocks included, so a tool never acts on whichever duplicate it happens to find
 * first. Call before mutating anything. Null/undefined keys are skipped.
 *
 * @throws ToolValidationError ("Ambiguous block key") listing every match's location.
 */
export function assertUnambiguousLayoutKeys(
  context: Pick<BlockPropertyContext, "propertyValue">,
  model: { propertyAlias: string; culture?: string | null; segment?: string | null },
  keys: Array<string | null | undefined>
): void {
  const discovered = discoverAllBlockArrays(context.propertyValue, `property(${model.propertyAlias})`);
  const propertyKey = getPropertyKey(model.propertyAlias, model.culture, model.segment);
  for (const key of keys) {
    if (key) {
      assertUnambiguousBlockKey(discovered, key, "layout", propertyKey);
    }
  }
}

/**
 * Loads everything the document block tools need: the document plus its resolved block
 * property context (see resolveBlockPropertyContext).
 */
export async function loadDocumentBlockContext(model: {
  documentId: string;
  propertyAlias: string;
  culture?: string | null;
  segment?: string | null;
}): Promise<DocumentBlockContext> {
  const client = UmbracoManagementClient.getClient();
  const document = await client.getDocumentById(model.documentId);
  const context = await resolveBlockPropertyContext(
    { values: document.values, contentTypeId: document.documentType.id, ownerLabel: "document" },
    model
  );
  return { document, ...context };
}

/**
 * Writes the (mutated) document back in one PUT, the same way update-block-property does.
 */
export async function saveDocumentValues(documentId: string, document: DocumentResponseModel): Promise<void> {
  const client = UmbracoManagementClient.getClient();

  const values: DocumentValueModel[] = document.values.map(v => ({
    alias: v.alias,
    culture: v.culture,
    segment: v.segment,
    value: v.value
  }));

  const variants: DocumentVariantRequestModel[] = document.variants.map(v => ({
    culture: v.culture,
    name: v.name
  }));

  const payload: UpdateDocumentRequestModel = {
    values,
    variants,
    template: document.template
  };

  await client.putDocumentById(documentId, payload);
}

function collectExternalContentKeys(items: BlockLayoutItem[], keys: Set<string>): Set<string> {
  for (const item of items) {
    if (item.isExternalContent === true) {
      keys.add(item.contentKey);
    }
    for (const area of item.areas ?? []) {
      collectExternalContentKeys(Array.isArray(area.items) ? area.items : [], keys);
    }
  }
  return keys;
}

/**
 * Builds what moveBlock needs to move a BlockGrid block into another container, or undefined
 * when the move has no destination or the property isn't a BlockGrid. Library (external)
 * blocks have no contentData entry, so their element types are read from their Elements; an
 * Element that can't be read is left unresolved (and refused by the move if it matters).
 */
export async function resolveGridMoveOptions(
  context: Pick<BlockPropertyContext, "kind" | "container" | "blockConfigs" | "dataTypeValues">,
  target: BlockMoveDestination
): Promise<GridMoveOptions | undefined> {
  if (context.kind !== "BlockGrid" || !hasDestination(target)) {
    return undefined;
  }

  const contentTypeKeys = new Map<string, string>(
    context.container.contentData.map(b => [b.key, b.contentTypeKey])
  );
  const external = [...collectExternalContentKeys(context.container.layoutItems, new Set())]
    .filter(key => !contentTypeKeys.has(key));
  if (external.length > 0) {
    const client = UmbracoManagementClient.getClient();
    await Promise.all(external.map(async key => {
      try {
        contentTypeKeys.set(key, (await client.getElementById(key)).documentType.id);
      } catch {
        // Unresolvable Library Element: left out of the map.
      }
    }));
  }

  const configValue = (alias: string) => context.dataTypeValues.find(v => v.alias === alias)?.value;
  const gridColumns = Number(configValue("gridColumns"));
  const validationLimit = configValue("validationLimit") as { max?: number | null } | null | undefined;
  return {
    blockConfigs: context.blockConfigs,
    gridColumns: Number.isFinite(gridColumns) && gridColumns > 0 ? gridColumns : DEFAULT_GRID_COLUMN_SPAN,
    rootMaxAllowed: typeof validationLimit?.max === "number" ? validationLimit.max : null,
    contentTypeKeyOf: key => contentTypeKeys.get(key)
  };
}
