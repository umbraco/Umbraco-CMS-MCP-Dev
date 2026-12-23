import CreateDocumentBlockTool, { createDocumentBlockOutputSchema } from "../put/create-document-block.js";
import { DocumentBuilder } from "./helpers/document-builder.js";
import { ElementBuilder } from "../../element/__tests__/helpers/element-builder.js";
import { ElementTestHelper } from "../../element/__tests__/helpers/element-test-helper.js";
import {
  DocumentBlockTestHelper,
  createBlockSnapshotResult,
  DOCUMENT_BLOCK_AREA_KEY,
  DOCUMENT_BLOCK_PROPERTY_ALIASES as ALIASES,
  DEFAULT_CULTURE,
  SECOND_CULTURE,
  type DocumentBlockInfrastructure,
  type ToolCallArgs
} from "./helpers/document-block-test-helper.js";
import { z } from "zod";
import { BLANK_UUID } from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  setupTestEnvironment,
  validateStructuredContent,
  validateErrorResult,
} from "@umbraco-cms/mcp-server-sdk/testing";

type CreateDocumentBlockArgs = Parameters<typeof CreateDocumentBlockTool.handler>[0];

const TEST_DOCUMENT_NAME = "_Test Create Document Block";
const TEST_VARIANT_DOCUMENT_NAME = "_Test Create Document Block Variant";
const TEST_VARIANT_DOCUMENT_NAME_DA = "_Test Create Document Block Variant DA";
const EXISTING_KEY = "7d0e9c1a-1b2c-4d3e-8f4a-5b6c7d8e9f01";
const DOCUMENT_ID_PLACEHOLDER = "7d0e9c1a-1b2c-4d3e-8f4a-5b6c7d8e9f03";
const MISSING_KEY = "7d0e9c1a-1b2c-4d3e-8f4a-5b6c7d8e9f02";
const FIRST_TITLE = "First block";
const NEW_TITLE = "New block";
const EN_TITLE = "English title";
const DA_TITLE = "Dansk titel";
const CSS_CLASS = "highlight";

describe("create-document-block", () => {
  setupTestEnvironment();

  let infra: DocumentBlockInfrastructure;

  beforeEach(async () => {
    await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME, TEST_VARIANT_DOCUMENT_NAME]);
    infra = await DocumentBlockTestHelper.createInfrastructure();
  });

  afterEach(async () => {
    await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME, TEST_VARIANT_DOCUMENT_NAME]);
  });

  const call = (args: ToolCallArgs<CreateDocumentBlockArgs>) =>
    CreateDocumentBlockTool.handler(
      { culture: null, segment: null, ...args } as CreateDocumentBlockArgs,
      createMockRequestHandlerExtra()
    );

  const createDocument = async (values: Record<string, unknown> = {}) => {
    const builder = new DocumentBuilder().withName(TEST_DOCUMENT_NAME).withDocumentType(infra.docTypeId);
    for (const [alias, value] of Object.entries(values)) {
      builder.withValue(alias, value);
    }
    return (await builder.create()).getId();
  };

  const existingBlockList = () => ({
    layout: { "Umbraco.BlockList": [{ contentKey: EXISTING_KEY }] },
    contentData: [{ key: EXISTING_KEY, contentTypeKey: infra.elementTypeId, values: [{ alias: "title", value: FIRST_TITLE }] }],
    settingsData: [],
    expose: [{ contentKey: EXISTING_KEY, culture: null }]
  });

  describe("BlockList", () => {
    it("should write contentData, expose, and layout into an empty property", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }]
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      expect(value.layout["Umbraco.BlockList"]).toHaveLength(1);
      expect(value.layout["Umbraco.BlockList"][0]).toMatchObject({ contentKey });
      expect(value.contentData).toHaveLength(1);
      expect(value.contentData[0].key).toBe(contentKey);
      expect(value.contentData[0].values.find((v) => v.alias === "title")?.value).toBe(NEW_TITLE);
      expect(value.expose).toEqual([{ contentKey, culture: null }]);
    });

    it("should create an empty settings entry when the block type has settings and none are given", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }]
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      const layout = value.layout["Umbraco.BlockList"];
      expect(layout[0]).toMatchObject({ contentKey });
      expect(layout[0].settingsKey).toBeTruthy();
      expect(value.settingsData).toHaveLength(1);
      expect(value.settingsData[0].key).toBe(layout[0].settingsKey);
      expect(value.settingsData[0].contentTypeKey).toBe(infra.settingsTypeId);
      expect(value.settingsData[0].values ?? []).toEqual([]);
    });

    it("should insert before an existing sibling with settings", async () => {
      // Arrange
      const documentId = await createDocument({ [ALIASES.blockList]: existingBlockList() });

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        settings: { properties: [{ alias: "cssClass", value: CSS_CLASS }] },
        placement: { position: "before", contentKey: EXISTING_KEY }
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      const layout = value.layout["Umbraco.BlockList"];
      expect(layout.map((l) => l.contentKey)).toEqual([contentKey, EXISTING_KEY]);
      expect(value.settingsData).toHaveLength(1);
      expect(value.settingsData[0].key).toBe(layout[0].settingsKey);
      expect(value.settingsData[0].contentTypeKey).toBe(infra.settingsTypeId);
      expect(value.expose.map((e) => e.contentKey)).toEqual(expect.arrayContaining([EXISTING_KEY, contentKey]));
    });

    it("should write nothing when the sibling does not exist", async () => {
      // Arrange
      const documentId = await createDocument({ [ALIASES.blockList]: existingBlockList() });

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        placement: { position: "after", contentKey: MISSING_KEY }
      });

      // Assert - error, and none of contentData/expose/layout was written
      expect(result).toMatchSnapshot();
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      expect(value.contentData).toHaveLength(1);
      expect(value.expose).toHaveLength(1);
      expect(value.layout["Umbraco.BlockList"]).toHaveLength(1);
    });

    it("should write nothing when the sibling key matches more than one block", async () => {
      // Arrange - the same key twice, as left by a copy that kept its keys
      const documentId = await createDocument({
        [ALIASES.blockList]: {
          layout: { "Umbraco.BlockList": [{ contentKey: EXISTING_KEY }, { contentKey: EXISTING_KEY }] },
          contentData: [
            { key: EXISTING_KEY, contentTypeKey: infra.elementTypeId, values: [{ alias: "title", value: FIRST_TITLE }] },
            { key: EXISTING_KEY, contentTypeKey: infra.elementTypeId, values: [{ alias: "title", value: "Copy" }] }
          ],
          settingsData: [],
          expose: [{ contentKey: EXISTING_KEY, culture: null }]
        }
      });
      const before = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        placement: { position: "after", contentKey: EXISTING_KEY }
      });

      // Assert - rejected as ambiguous, and nothing written
      expect(result.isError).toBe(true);
      const error = validateErrorResult(result) as { title?: string; matches?: unknown[] };
      expect(error.title).toBe("Ambiguous block key");
      expect(error.matches).toHaveLength(2);
      expect(await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList)).toEqual(before);
    });

    it("should reject grid options and element types the data type does not allow", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const gridResult = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        grid: { columnSpan: 6 }
      });
      const typeResult = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.containerTypeId
      });

      // Assert
      expect(gridResult).toMatchSnapshot();
      expect(typeResult.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(typeResult))).toContain("Element type not allowed");
    });
  });

  describe("BlockGrid", () => {
    it("should insert into a named area of a block created by this tool", async () => {
      // Arrange - document with an empty grid; the parent container is created by the tool itself
      const documentId = await createDocument();
      const parentResult = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentTypeKey: infra.containerTypeId,
        properties: [{ alias: "heading", value: FIRST_TITLE }]
      });
      const parentKey = validateStructuredContent(parentResult, createDocumentBlockOutputSchema).results[0].contentKey;

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        grid: { areaKey: DOCUMENT_BLOCK_AREA_KEY, parentContentKey: parentKey, columnSpan: 6 }
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const childKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);
      const root = value.layout["Umbraco.BlockGrid"];
      expect(root).toHaveLength(1);
      expect(root[0]).toMatchObject({ contentKey: parentKey, columnSpan: 12, rowSpan: 1 });
      const area = root[0].areas.find((a) => a.key === DOCUMENT_BLOCK_AREA_KEY)!;
      expect(area.items).toHaveLength(1);
      expect(area.items[0]).toMatchObject({ contentKey: childKey, columnSpan: 6, rowSpan: 1 });
      expect(value.contentData.map((b) => b.key)).toEqual([parentKey, childKey]);
      // Expose order carries no meaning and Umbraco 19 does not preserve it on save.
      expect(value.expose.map((e) => e.contentKey).sort()).toEqual([parentKey, childKey].sort());
    });

    it("should reject an element type the area does not allow", async () => {
      // Arrange
      const documentId = await createDocument();
      const parentResult = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentTypeKey: infra.containerTypeId
      });
      const parentKey = validateStructuredContent(parentResult, createDocumentBlockOutputSchema).results[0].contentKey;

      // Act - the container block type has allowInAreas: false
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentTypeKey: infra.containerTypeId,
        grid: { areaKey: DOCUMENT_BLOCK_AREA_KEY, parentContentKey: parentKey }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("not allowed in areas");
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);
      expect(value.contentData).toHaveLength(1);
    });
  });

  describe("BlockGrid area target", () => {
    const inputSchema = z.object(CreateDocumentBlockTool.inputSchema);
    const baseInput = {
      documentId: DOCUMENT_ID_PLACEHOLDER,
      propertyAlias: ALIASES.blockGrid,
      contentTypeKey: EXISTING_KEY
    };

    it.each([
      ["areaKey without parentContentKey", { areaKey: DOCUMENT_BLOCK_AREA_KEY }],
      ["parentContentKey without areaKey", { parentContentKey: EXISTING_KEY }]
    ])("should reject %s", async (_label, grid) => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const parsed = inputSchema.safeParse({ ...baseInput, grid });
      const result = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentTypeKey: infra.elementTypeId, grid });

      // Assert - rejected by the schema, and by the handler for callers that bypass it
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map(i => i.message)).toContain("areaKey and parentContentKey must be provided together");
      expect(inputSchema.safeParse({ ...baseInput, grid: { areaKey: DOCUMENT_BLOCK_AREA_KEY, parentContentKey: EXISTING_KEY } }).success).toBe(true);
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("must be provided together");
      expect(await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).toBeFalsy();
    });

    it.each([0, 1])("should reject an insert beyond an area's maxAllowed of %i", async (maxAllowed) => {
      // Arrange - recreate the infrastructure with a capped area, then fill it to capacity
      await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME]);
      infra = await DocumentBlockTestHelper.createInfrastructure({ areaMaxAllowed: maxAllowed });
      const documentId = await createDocument();
      const parentResult = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentTypeKey: infra.containerTypeId });
      const parentKey = validateStructuredContent(parentResult, createDocumentBlockOutputSchema).results[0].contentKey;
      const grid = { areaKey: DOCUMENT_BLOCK_AREA_KEY, parentContentKey: parentKey };
      for (let i = 0; i < maxAllowed; i++) {
        const filled = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentTypeKey: infra.elementTypeId, grid });
        validateStructuredContent(filled, createDocumentBlockOutputSchema);
      }

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentTypeKey: infra.elementTypeId, grid });

      // Assert - rejected, and the area keeps exactly maxAllowed blocks
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Area is full");
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);
      const area = value.layout["Umbraco.BlockGrid"][0].areas.find((a) => a.key === DOCUMENT_BLOCK_AREA_KEY)!;
      expect(area.items).toHaveLength(maxAllowed);
      expect(value.contentData).toHaveLength(1 + maxAllowed);
      expect(value.expose).toHaveLength(1 + maxAllowed);
    });
  });

  describe("RichText", () => {
    it("should write nothing when the sibling does not exist", async () => {
      // Arrange
      const documentId = await createDocument({
        [ALIASES.richText]: {
          markup: `<p>Intro</p><umb-rte-block data-content-key="${EXISTING_KEY}"><!--Umbraco-Block--></umb-rte-block>`,
          blocks: {
            layout: { "Umbraco.RichText": [{ contentKey: EXISTING_KEY }] },
            contentData: [{ key: EXISTING_KEY, contentTypeKey: infra.elementTypeId, values: [{ alias: "title", value: FIRST_TITLE }] }],
            settingsData: [],
            expose: [{ contentKey: EXISTING_KEY, culture: null }]
          }
        }
      });
      const before = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.richText,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        placement: { position: "after", contentKey: MISSING_KEY }
      });

      // Assert - error, and none of markup/layout/contentData/expose was written
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Sibling block not found");
      const after = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(after.markup).toEqual(before.markup);
      expect(after.blocks.layout).toEqual(before.blocks.layout);
      expect(after.blocks.contentData).toEqual(before.blocks.contentData);
      expect(after.blocks.expose).toEqual(before.blocks.expose);
      expect(after.blocks.contentData).toHaveLength(1);
    });

    it("should write the markup element alongside the layout entry", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.richText,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }]
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(value.markup).toContain(`data-content-key="${contentKey}"`);
      expect(value.blocks.layout["Umbraco.RichText"]).toHaveLength(1);
      expect(value.blocks.layout["Umbraco.RichText"][0]).toMatchObject({ contentKey });
      expect(value.blocks.contentData[0].key).toBe(contentKey);
      expect(value.blocks.expose).toEqual([{ contentKey, culture: null }]);
    });
  });

  describe("culture variance", () => {
    it("should write one expose entry per culture for a culture-variant block", async () => {
      // Arrange
      const { variantElementTypeId, variantDocTypeId } = await DocumentBlockTestHelper.createVariantInfrastructure();
      const documentId = (await new DocumentBuilder()
        .withDocumentType(variantDocTypeId)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME, DEFAULT_CULTURE)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME_DA, SECOND_CULTURE)
        .create()).getId();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.variantBlockList,
        contentTypeKey: variantElementTypeId,
        properties: [
          { alias: "title", value: EN_TITLE, culture: DEFAULT_CULTURE },
          { alias: "title", value: DA_TITLE, culture: SECOND_CULTURE }
        ]
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.variantBlockList);
      expect(value.expose).toEqual(expect.arrayContaining([
        { contentKey, culture: DEFAULT_CULTURE },
        { contentKey, culture: SECOND_CULTURE }
      ]));
      expect(value.expose).toHaveLength(2);
      const titles = value.contentData[0].values.filter((v) => v.alias === "title");
      expect(titles).toEqual(expect.arrayContaining([
        expect.objectContaining({ culture: DEFAULT_CULTURE, value: EN_TITLE }),
        expect.objectContaining({ culture: SECOND_CULTURE, value: DA_TITLE })
      ]));
    });

    it("should expose a culture-variant block in the document's cultures when no culture is given", async () => {
      // Arrange
      const { variantElementTypeId, variantDocTypeId } = await DocumentBlockTestHelper.createVariantInfrastructure();
      const documentId = (await new DocumentBuilder()
        .withDocumentType(variantDocTypeId)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME, DEFAULT_CULTURE)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME_DA, SECOND_CULTURE)
        .create()).getId();

      // Act - no model.culture and no per-property culture
      const result = await call({
        documentId,
        propertyAlias: ALIASES.variantBlockList,
        contentTypeKey: variantElementTypeId
      });

      // Assert - one expose entry per existing document culture
      const contentKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.variantBlockList);
      expect(value.expose).toHaveLength(2);
      expect(value.expose).toEqual(expect.arrayContaining([
        { contentKey, culture: DEFAULT_CULTURE },
        { contentKey, culture: SECOND_CULTURE }
      ]));
    });
  });

  describe("expectedKind", () => {
    it("should write nothing when the property uses a different editor", async () => {
      // Arrange
      const documentId = await createDocument({ [ALIASES.blockList]: existingBlockList() });

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        expectedKind: "BlockGrid"
      });

      // Assert - error naming the actual editor, and none of contentData/expose/layout was written
      expect(result).toMatchSnapshot();
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      expect(value.contentData).toHaveLength(1);
      expect(value.expose).toHaveLength(1);
      expect(value.layout["Umbraco.BlockList"]).toHaveLength(1);
    });

    it("should create the block and return its kind when the editor matches", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.richText,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        expectedKind: "RichText"
      });

      // Assert
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const output = validateStructuredContent(result, createDocumentBlockOutputSchema);
      expect(output.kind).toBe("RichText");
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(value.blocks.contentData.map((b) => b.key)).toEqual([output.results[0].contentKey]);
    });
  });

  it("should handle a non-existent document", async () => {
    // Act
    const result = await call({
      documentId: BLANK_UUID,
      propertyAlias: ALIASES.blockList,
      contentTypeKey: infra.elementTypeId
    });

    // Assert
    expect(result).toMatchSnapshot();
  });

  describe("Library elements", () => {
    const LIBRARY_ELEMENT_NAME = "_Test Create Block Library Element";
    const LIBRARY_CONTAINER_NAME = "_Test Create Block Library Container";

    // Elements must go before the element types the outer afterEach deletes.
    afterEach(async () => {
      await ElementTestHelper.cleanup(LIBRARY_ELEMENT_NAME);
      await ElementTestHelper.cleanup(LIBRARY_CONTAINER_NAME);
    });

    const createLibraryElement = async (name: string, contentTypeKey: string, alias: string) =>
      (await new ElementBuilder()
        .withName(name)
        .withDocumentType(contentTypeKey)
        .withValue(alias, name)
        .create()).getId();

    it("should insert a Library Element as a layout reference without contentData or expose", async () => {
      // Arrange
      const documentId = await createDocument();
      const elementId = await createLibraryElement(LIBRARY_ELEMENT_NAME, infra.elementTypeId, "title");

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockList, libraryElementId: elementId });

      // Assert
      const created = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0];
      expect(created.contentKey).toBe(elementId);
      expect(created.layoutKey).toBeDefined();
      expect(createBlockSnapshotResult(result, documentId)).toMatchSnapshot();
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      const layout = value.layout["Umbraco.BlockList"];
      expect(layout).toHaveLength(1);
      expect(layout[0]).toMatchObject({ key: created.layoutKey, contentKey: elementId, isExternalContent: true });
      expect(value.contentData).toEqual([]);
      expect(value.expose).toEqual([]);
      // The block type has a settings element type, so a local settings entry is created as usual.
      expect(value.settingsData).toHaveLength(1);
      expect(layout[0].settingsKey).toBe(value.settingsData[0].key);
    });

    it("should reject properties for a Library Element", async () => {
      // Arrange
      const documentId = await createDocument();
      const elementId = await createLibraryElement(LIBRARY_ELEMENT_NAME, infra.elementTypeId, "title");

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        libraryElementId: elementId,
        properties: [{ alias: "title", value: NEW_TITLE }]
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Properties not supported for Library blocks");
    });

    it("should require exactly one of contentTypeKey or libraryElementId", async () => {
      // Arrange
      const documentId = await createDocument();
      const elementId = await createLibraryElement(LIBRARY_ELEMENT_NAME, infra.elementTypeId, "title");

      // Act
      const both = await call({ documentId, propertyAlias: ALIASES.blockList, contentTypeKey: infra.elementTypeId, libraryElementId: elementId });
      const neither = await call({ documentId, propertyAlias: ALIASES.blockList });

      // Assert
      expect(JSON.stringify(validateErrorResult(both))).toContain("Invalid block source");
      expect(JSON.stringify(validateErrorResult(neither))).toContain("Invalid block source");
    });

    it("should reject a Library Element whose element type is not a configured block", async () => {
      // Arrange - the container type is configured on the grid, not on the BlockList
      const documentId = await createDocument();
      const elementId = await createLibraryElement(LIBRARY_CONTAINER_NAME, infra.containerTypeId, "heading");

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockList, libraryElementId: elementId });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Element type not allowed");
    });

    it("should reject an unknown Library Element", async () => {
      // Arrange
      const documentId = await createDocument();

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockList, libraryElementId: BLANK_UUID });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Library Element not found");
    });

    it("should insert a local block into an area of a Library Element block in a BlockGrid", async () => {
      // Arrange - a Library container placed at the grid root
      const documentId = await createDocument();
      const containerId = await createLibraryElement(LIBRARY_CONTAINER_NAME, infra.containerTypeId, "heading");
      const parentResult = await call({ documentId, propertyAlias: ALIASES.blockGrid, libraryElementId: containerId });
      expect(parentResult.isError).toBeFalsy();

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentTypeKey: infra.elementTypeId,
        properties: [{ alias: "title", value: NEW_TITLE }],
        grid: { areaKey: DOCUMENT_BLOCK_AREA_KEY, parentContentKey: containerId }
      });

      // Assert
      expect(result.isError).toBeFalsy();
      const childKey = validateStructuredContent(result, createDocumentBlockOutputSchema).results[0].contentKey;
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);
      const root = value.layout["Umbraco.BlockGrid"];
      expect(root).toHaveLength(1);
      expect(root[0]).toMatchObject({ contentKey: containerId, isExternalContent: true });
      const area = root[0].areas.find((a) => a.key === DOCUMENT_BLOCK_AREA_KEY)!;
      expect(area.items.map((i) => i.contentKey)).toEqual([childKey]);
      expect(value.contentData.map((b) => b.key)).toEqual([childKey]);
    });

    it("should write the markup element for a Library Element in a RichText property", async () => {
      // Arrange
      const documentId = await createDocument();
      const elementId = await createLibraryElement(LIBRARY_ELEMENT_NAME, infra.elementTypeId, "title");

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.richText, libraryElementId: elementId });

      // Assert
      expect(result.isError).toBeFalsy();
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(value.markup).toContain(`data-content-key="${elementId}"`);
      expect(value.blocks.layout["Umbraco.RichText"]).toEqual([
        expect.objectContaining({ contentKey: elementId, isExternalContent: true })
      ]);
      expect(value.blocks.contentData).toEqual([]);
    });
  });
});
