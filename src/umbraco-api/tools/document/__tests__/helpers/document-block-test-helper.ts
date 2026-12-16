import { UmbracoManagementClient } from "@umb-management-client";
import { BLANK_UUID, TextString_DATA_TYPE_ID } from "@umbraco-cms/mcp-server-sdk";
import { createSnapshotResult } from "@umbraco-cms/mcp-server-sdk/testing";
import { DocumentTestHelper } from "./document-test-helper.js";
import { DocumentTypeBuilder } from "../../../document-type/__tests__/helpers/document-type-builder.js";
import { DocumentTypeTestHelper } from "../../../document-type/__tests__/helpers/document-type-test-helper.js";
import { DataTypeBuilder } from "../../../data-type/__tests__/helpers/data-type-builder.js";
import { DataTypeTestHelper } from "../../../data-type/__tests__/helpers/data-type-test-helper.js";
import { LanguageBuilder } from "../../../language/__tests__/helpers/language-builder.js";
import type { BlockLayoutItem } from "../../put/helpers/block-builder.js";
import type { BlockDataItem, BlockExposeItem } from "../../put/helpers/block-discovery.js";

/** A layout item as read back in tests, with BlockGrid areas always treated as present. */
export interface TestBlockLayoutItem extends BlockLayoutItem {
  areas: Array<{ key: string; items: TestBlockLayoutItem[] }>;
}

/**
 * A block property value as read back in tests: a BlockList/BlockGrid value, or a RichText
 * value (markup + nested `blocks`). Fields are typed as present so assertions can navigate freely.
 */
export interface TestBlockValue {
  layout: Record<string, TestBlockLayoutItem[]>;
  contentData: BlockDataItem[];
  settingsData: BlockDataItem[];
  expose: BlockExposeItem[];
  markup: string;
  blocks: TestBlockValue;
}

/**
 * A tool handler's argument type with every key that accepts `undefined` made optional, so tests
 * can omit optional inputs the way an MCP client would (handler args are zod output types, where
 * optional keys are required-but-undefined).
 */
export type ToolCallArgs<T> = {
  [K in keyof T as undefined extends T[K] ? K : never]?: T[K];
} & {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

/** A tool result as passed through createSnapshotResult. */
type SnapshotResult = {
  structuredContent?: unknown;
  content?: Array<{ type?: string; text?: string }>;
  [extra: string]: unknown;
};

/**
 * Names of every entity the block infrastructure creates, so cleanup can find them by name
 * (including leftovers from a previously failed run).
 */
export const DOCUMENT_BLOCK_NAMES = {
  element: "_Test DocBlock Element",
  settings: "_Test DocBlock Settings",
  container: "_Test DocBlock Container",
  variantElement: "_Test DocBlock Variant Element",
  blockListDataType: "_Test DocBlock BlockList",
  blockGridDataType: "_Test DocBlock BlockGrid",
  rteDataType: "_Test DocBlock RichText",
  variantBlockListDataType: "_Test DocBlock Variant BlockList",
  docType: "_Test DocBlock DocType",
  variantDocType: "_Test DocBlock Variant DocType",
} as const;

/** Key of the named area configured on the container block type in the BlockGrid data type. */
export const DOCUMENT_BLOCK_AREA_KEY = "6a1f4b2e-3c5d-4e7f-8a9b-0c1d2e3f4a5b";

export const DOCUMENT_BLOCK_PROPERTY_ALIASES = {
  blockList: "blockList",
  blockGrid: "blockGrid",
  richText: "richText",
  variantBlockList: "variantBlocks",
  /** A culture-variant BlockList property (each culture has its own block value) on the variant doc type. */
  cultureVariantBlockList: "cultureVariantBlocks",
  /** A plain TextString property, for "not a block property" cases. */
  text: "plainText",
} as const;

export const SECOND_CULTURE = "da-DK";
export const DEFAULT_CULTURE = "en-US";

export interface DocumentBlockInfrastructure {
  elementTypeId: string;
  settingsTypeId: string;
  containerTypeId: string;
  docTypeId: string;
}

export interface DocumentBlockInfrastructureOptions {
  /** maxAllowed for the container block type's named area (default null: unlimited). */
  areaMaxAllowed?: number | null;
}

export interface VariantDocumentBlockInfrastructure {
  variantElementTypeId: string;
  variantDocTypeId: string;
}

async function createElementType(name: string, propertyAlias: string, variesByCulture = false): Promise<string> {
  const builder = await new DocumentTypeBuilder()
    .withName(name)
    .asElement(true)
    .variesByCulture(variesByCulture)
    .withProperty(propertyAlias, propertyAlias, TextString_DATA_TYPE_ID, { variesByCulture })
    .create();
  return builder.getId();
}

/**
 * Builds the infrastructure used by the create/delete/move-document-block integration tests:
 * element types, BlockList/BlockGrid/RichText data types, and a document type with one
 * property of each.
 */
export class DocumentBlockTestHelper {
  private static createdLanguage: LanguageBuilder | null = null;

  static async createInfrastructure(options: DocumentBlockInfrastructureOptions = {}): Promise<DocumentBlockInfrastructure> {
    const elementTypeId = await createElementType(DOCUMENT_BLOCK_NAMES.element, "title");
    const settingsTypeId = await createElementType(DOCUMENT_BLOCK_NAMES.settings, "cssClass");
    const containerTypeId = await createElementType(DOCUMENT_BLOCK_NAMES.container, "heading");

    const blockList = await new DataTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.blockListDataType)
      .withEditorAlias("Umbraco.BlockList")
      .withEditorUiAlias("Umb.PropertyEditorUi.BlockList")
      .withValue("blocks", [
        { contentElementTypeKey: elementTypeId, settingsElementTypeKey: settingsTypeId, label: "Element" }
      ])
      .create();

    const blockGrid = await new DataTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.blockGridDataType)
      .withEditorAlias("Umbraco.BlockGrid")
      .withEditorUiAlias("Umb.PropertyEditorUi.BlockGrid")
      .withValue("gridColumns", 12)
      .withValue("blocks", [
        {
          contentElementTypeKey: elementTypeId,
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
              key: DOCUMENT_BLOCK_AREA_KEY,
              alias: "main",
              columnSpan: 12,
              rowSpan: 1,
              minAllowed: 0,
              maxAllowed: options.areaMaxAllowed ?? null,
              specifiedAllowance: []
            }
          ]
        }
      ])
      .create();

    const richText = await new DataTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.rteDataType)
      .withEditorAlias("Umbraco.RichText")
      .withEditorUiAlias("Umb.PropertyEditorUi.Tiptap")
      .withValue("blocks", [{ contentElementTypeKey: elementTypeId, label: "Element" }])
      .create();

    const docType = await new DocumentTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.docType)
      .allowAsRoot(true)
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.blockList, "Block List", blockList.getId(), { container: "Block List" })
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.blockGrid, "Block Grid", blockGrid.getId(), { container: "Block Grid" })
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.richText, "Rich Text", richText.getId(), { container: "Rich Text" })
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.text, "Plain Text", TextString_DATA_TYPE_ID, { container: "Text" })
      .create();

    return { elementTypeId, settingsTypeId, containerTypeId, docTypeId: docType.getId() };
  }

  /**
   * Builds a culture-variant document type with an invariant BlockList property whose element
   * type varies by culture (block-level variance), plus a culture-variant BlockList property
   * (property-level variance: each culture holds its own block value). Ensures the second culture exists.
   */
  static async createVariantInfrastructure(): Promise<VariantDocumentBlockInfrastructure> {
    const client = UmbracoManagementClient.getClient();
    const languages = await client.getLanguage({});
    if (!languages.items.some(l => l.isoCode === SECOND_CULTURE)) {
      this.createdLanguage = await new LanguageBuilder()
        .withName("Danish (Denmark)")
        .withIsoCode(SECOND_CULTURE)
        .withIsDefault(false)
        .withIsMandatory(false)
        .withFallbackIsoCode(null)
        .create();
    }

    const variantElementTypeId = await createElementType(DOCUMENT_BLOCK_NAMES.variantElement, "title", true);

    const blockList = await new DataTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.variantBlockListDataType)
      .withEditorAlias("Umbraco.BlockList")
      .withEditorUiAlias("Umb.PropertyEditorUi.BlockList")
      .withValue("blocks", [{ contentElementTypeKey: variantElementTypeId, label: "Variant Element" }])
      .create();

    const docType = await new DocumentTypeBuilder()
      .withName(DOCUMENT_BLOCK_NAMES.variantDocType)
      .allowAsRoot(true)
      .variesByCulture(true)
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.variantBlockList, "Variant Blocks", blockList.getId())
      .withProperty(DOCUMENT_BLOCK_PROPERTY_ALIASES.cultureVariantBlockList, "Culture Variant Blocks", blockList.getId(), { variesByCulture: true, container: "Culture Variant Blocks" })
      .create();

    return { variantElementTypeId, variantDocTypeId: docType.getId() };
  }

  /**
   * Reads a property value straight from the document (bypassing the tools under test).
   */
  static async getPropertyValue(documentId: string, alias: string, culture: string | null = null): Promise<TestBlockValue> {
    const client = UmbracoManagementClient.getClient();
    const document = await client.getDocumentById(documentId);
    return document.values.find(v => v.alias === alias && (v.culture ?? null) === culture)?.value as TestBlockValue;
  }

  /**
   * Deletes the given documents and all block infrastructure, in dependency order.
   */
  static async cleanup(documentNames: string[]): Promise<void> {
    for (const name of documentNames) {
      await DocumentTestHelper.cleanup(name);
    }
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.docType);
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.variantDocType);
    await DataTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.blockListDataType);
    await DataTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.blockGridDataType);
    await DataTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.rteDataType);
    await DataTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.variantBlockListDataType);
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.element);
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.settings);
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.container);
    await DocumentTypeTestHelper.cleanup(DOCUMENT_BLOCK_NAMES.variantElement);
    if (this.createdLanguage) {
      await this.createdLanguage.cleanup();
      this.createdLanguage = null;
    }
  }
}

/**
 * createSnapshotResult, plus normalisation of the generated layout key (Umbraco 19+) that block
 * tools return per result — the SDK normaliser only covers contentKey.
 */
export function createBlockSnapshotResult(result: unknown, idToReplace?: string): SnapshotResult {
  const snapshot: SnapshotResult = createSnapshotResult(result, idToReplace);
  const normalise = (content: unknown) => {
    const c = content as { results?: unknown } | null | undefined;
    if (c && Array.isArray(c.results)) {
      c.results = c.results.map((r: { layoutKey?: string }) => (r.layoutKey ? { ...r, layoutKey: BLANK_UUID } : r));
    }
    return content;
  };
  if (snapshot?.structuredContent) {
    snapshot.structuredContent = normalise(snapshot.structuredContent);
  }
  if (Array.isArray(snapshot?.content)) {
    snapshot.content = snapshot.content.map((c) => {
      if (c?.type !== "text") return c;
      try {
        return { ...c, text: JSON.stringify(normalise(JSON.parse(c.text!))) };
      } catch {
        return c;
      }
    });
  }
  return snapshot;
}
