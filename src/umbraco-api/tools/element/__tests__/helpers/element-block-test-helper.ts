import { UmbracoManagementClient } from "@umb-management-client";
import { TextString_DATA_TYPE_ID } from "@umbraco-cms/mcp-server-sdk";
import { ElementBuilder } from "./element-builder.js";
import { ElementTestHelper } from "./element-test-helper.js";
import { DocumentTypeBuilder } from "../../../document-type/__tests__/helpers/document-type-builder.js";
import { DocumentTypeTestHelper } from "../../../document-type/__tests__/helpers/document-type-test-helper.js";
import { DataTypeBuilder } from "../../../data-type/__tests__/helpers/data-type-builder.js";
import { DataTypeTestHelper } from "../../../data-type/__tests__/helpers/data-type-test-helper.js";

/**
 * Names of every entity the element block infrastructure creates, so cleanup can find them by
 * name (including leftovers from a previously failed run).
 */
export const ELEMENT_BLOCK_NAMES = {
  blockElement: "_Test ElBlock Element",
  settings: "_Test ElBlock Settings",
  container: "_Test ElBlock Container",
  blockListDataType: "_Test ElBlock BlockList",
  blockGridDataType: "_Test ElBlock BlockGrid",
  rteDataType: "_Test ElBlock RichText",
  elementType: "_Test ElBlock ElementType",
} as const;

/** Key of the named area configured on the container block type in the BlockGrid data type. */
export const ELEMENT_BLOCK_AREA_KEY = "8b2c5d3f-4e6a-4b7c-9d0e-1f2a3b4c5d6e";

export const ELEMENT_BLOCK_PROPERTY_ALIASES = {
  blockList: "blockList",
  blockGrid: "blockGrid",
  richText: "richText",
  /** A plain TextString property, for "not a block property" cases. */
  text: "plainText",
} as const;

export interface ElementBlockInfrastructure {
  blockElementTypeId: string;
  settingsTypeId: string;
  containerTypeId: string;
  /** Element type of the Library element that carries the block properties. */
  elementTypeId: string;
}

async function createBlockElementType(name: string, propertyAlias: string): Promise<string> {
  const builder = await new DocumentTypeBuilder()
    .withName(name)
    .asElement(true)
    .withProperty(propertyAlias, propertyAlias, TextString_DATA_TYPE_ID)
    .create();
  return builder.getId();
}

/**
 * Builds the infrastructure used by the element block integration tests (move-element-block):
 * block element types, BlockList/BlockGrid/RichText data types, and an element type with one
 * property of each plus a plain text property.
 */
export class ElementBlockTestHelper {
  static async createInfrastructure(): Promise<ElementBlockInfrastructure> {
    const blockElementTypeId = await createBlockElementType(ELEMENT_BLOCK_NAMES.blockElement, "title");
    const settingsTypeId = await createBlockElementType(ELEMENT_BLOCK_NAMES.settings, "cssClass");
    const containerTypeId = await createBlockElementType(ELEMENT_BLOCK_NAMES.container, "heading");

    const blockList = await new DataTypeBuilder()
      .withName(ELEMENT_BLOCK_NAMES.blockListDataType)
      .withEditorAlias("Umbraco.BlockList")
      .withEditorUiAlias("Umb.PropertyEditorUi.BlockList")
      .withValue("blocks", [
        { contentElementTypeKey: blockElementTypeId, settingsElementTypeKey: settingsTypeId, label: "Element" }
      ])
      .create();

    const blockGrid = await new DataTypeBuilder()
      .withName(ELEMENT_BLOCK_NAMES.blockGridDataType)
      .withEditorAlias("Umbraco.BlockGrid")
      .withEditorUiAlias("Umb.PropertyEditorUi.BlockGrid")
      .withValue("gridColumns", 12)
      .withValue("blocks", [
        {
          contentElementTypeKey: blockElementTypeId,
          label: "Element",
          columnSpanOptions: [],
          rowMinSpan: 1,
          rowMaxSpan: 1,
          allowAtRoot: true,
          allowInAreas: true
        },
        {
          contentElementTypeKey: containerTypeId,
          label: "Container",
          columnSpanOptions: [],
          rowMinSpan: 1,
          rowMaxSpan: 1,
          allowAtRoot: true,
          allowInAreas: false,
          areaGridColumns: 12,
          areas: [
            {
              key: ELEMENT_BLOCK_AREA_KEY,
              alias: "main",
              columnSpan: 12,
              rowSpan: 1,
              minAllowed: 0,
              maxAllowed: null,
              specifiedAllowance: []
            }
          ]
        }
      ])
      .create();

    const richText = await new DataTypeBuilder()
      .withName(ELEMENT_BLOCK_NAMES.rteDataType)
      .withEditorAlias("Umbraco.RichText")
      .withEditorUiAlias("Umb.PropertyEditorUi.Tiptap")
      .withValue("blocks", [{ contentElementTypeKey: blockElementTypeId, label: "Element" }])
      .create();

    // One group per property: properties sharing an unnamed group are not all persisted.
    const elementType = await new DocumentTypeBuilder()
      .withName(ELEMENT_BLOCK_NAMES.elementType)
      .allowAsRoot(true)
      .asElement(true)
      .withProperty(ELEMENT_BLOCK_PROPERTY_ALIASES.blockList, "Block List", blockList.getId(), { container: "Block List" })
      .withProperty(ELEMENT_BLOCK_PROPERTY_ALIASES.blockGrid, "Block Grid", blockGrid.getId(), { container: "Block Grid" })
      .withProperty(ELEMENT_BLOCK_PROPERTY_ALIASES.richText, "Rich Text", richText.getId(), { container: "Rich Text" })
      .withProperty(ELEMENT_BLOCK_PROPERTY_ALIASES.text, "Plain Text", TextString_DATA_TYPE_ID, { container: "Text" })
      .create();

    return { blockElementTypeId, settingsTypeId, containerTypeId, elementTypeId: elementType.getId() };
  }

  /**
   * Creates a Library element of the infrastructure's element type and seeds one property value.
   * Elements created from a freshly-created element type do not accept values at creation time,
   * so the value is written afterwards with a direct element update.
   */
  static async createElementWithValue(
    name: string,
    elementTypeId: string,
    alias: string,
    value: unknown
  ): Promise<string> {
    const elementId = (await new ElementBuilder()
      .withName(name)
      .withDocumentType(elementTypeId)
      .create()).getId();

    const client = UmbracoManagementClient.getClient();
    const element = await client.getElementById(elementId);
    await client.putElementById(elementId, {
      values: [
        ...element.values
          .filter(v => v.alias !== alias)
          .map(v => ({ alias: v.alias, culture: v.culture, segment: v.segment, value: v.value })),
        { alias, culture: null, segment: null, value }
      ],
      variants: element.variants.map(v => ({ culture: v.culture, segment: v.segment, name: v.name })),
    });
    return elementId;
  }

  /**
   * Reads an invariant property value straight from the element (bypassing the tools under test).
   */
  static async getPropertyValue(elementId: string, alias: string): Promise<unknown> {
    const client = UmbracoManagementClient.getClient();
    const element = await client.getElementById(elementId);
    return element.values.find(v => v.alias === alias && (v.culture ?? null) === null)?.value;
  }

  /**
   * Deletes the given elements and all block infrastructure, in dependency order.
   */
  static async cleanup(elementNames: string[]): Promise<void> {
    for (const name of elementNames) {
      await ElementTestHelper.cleanup(name);
    }
    await DocumentTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.elementType);
    await DataTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.blockListDataType);
    await DataTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.blockGridDataType);
    await DataTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.rteDataType);
    await DocumentTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.blockElement);
    await DocumentTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.settings);
    await DocumentTypeTestHelper.cleanup(ELEMENT_BLOCK_NAMES.container);
  }
}
