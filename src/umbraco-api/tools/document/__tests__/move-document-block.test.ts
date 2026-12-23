import MoveDocumentBlockTool, { moveBlockOutputSchema } from "../put/move-document-block.js";
import { DocumentBuilder } from "./helpers/document-builder.js";
import {
  DocumentBlockTestHelper,
  DOCUMENT_BLOCK_AREA_KEY,
  DOCUMENT_BLOCK_PROPERTY_ALIASES as ALIASES,
  DEFAULT_CULTURE,
  SECOND_CULTURE,
  type DocumentBlockInfrastructure,
  type TestBlockLayoutItem,
  type ToolCallArgs
} from "./helpers/document-block-test-helper.js";
import { BLANK_UUID } from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateStructuredContent,
  validateErrorResult,
} from "@umbraco-cms/mcp-server-sdk/testing";

type MoveDocumentBlockArgs = Parameters<typeof MoveDocumentBlockTool.handler>[0];

const TEST_DOCUMENT_NAME = "_Test Move Document Block";
const TEST_VARIANT_DOCUMENT_NAME = "_Test Move Document Block Variant";
const TEST_VARIANT_DOCUMENT_NAME_DA = "_Test Move Document Block Variant DA";
const KEY_A = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d01";
const KEY_B = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d02";
const KEY_C = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d03";
const KEY_D = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d04";
const KEY_E = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d07";
const SETTINGS_KEY_A = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d05";
const MISSING_KEY = "7c4e1a2b-3d5f-4a6b-8c7d-9e0f1a2b3d06";
const INTRO_MARKUP = "<p>Intro</p>";

const rteBlock = (key: string) => `<umb-rte-block data-content-key="${key}"><!--Umbraco-Block--></umb-rte-block>`;

describe("move-document-block", () => {
  setupTestEnvironment();

  let infra: DocumentBlockInfrastructure;

  beforeEach(async () => {
    await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME, TEST_VARIANT_DOCUMENT_NAME]);
    infra = await DocumentBlockTestHelper.createInfrastructure();
  });

  afterEach(async () => {
    await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME, TEST_VARIANT_DOCUMENT_NAME]);
  });

  const call = (args: ToolCallArgs<MoveDocumentBlockArgs>) =>
    MoveDocumentBlockTool.handler(
      { culture: null, segment: null, ...args } as MoveDocumentBlockArgs,
      createMockRequestHandlerExtra()
    );

  const createDocument = async (alias: string, value: unknown) =>
    (await new DocumentBuilder()
      .withName(TEST_DOCUMENT_NAME)
      .withDocumentType(infra.docTypeId)
      .withValue(alias, value)
      .create()).getId();

  const block = (key: string, contentTypeKey: string, title = key) =>
    ({ key, contentTypeKey, values: [{ alias: "title", culture: null, segment: null, value: title }] });
  const expose = (key: string) => ({ contentKey: key, culture: null, segment: null });

  const blockListValue = () => ({
    layout: { "Umbraco.BlockList": [{ contentKey: KEY_A, settingsKey: SETTINGS_KEY_A }, { contentKey: KEY_B }, { contentKey: KEY_C }] },
    contentData: [block(KEY_A, infra.elementTypeId), block(KEY_B, infra.elementTypeId), block(KEY_C, infra.elementTypeId)],
    settingsData: [{ key: SETTINGS_KEY_A, contentTypeKey: infra.settingsTypeId, values: [] }],
    expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C)]
  });

  describe("BlockList", () => {
    it("should move a block to last, keeping its settings paired", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockList, contentKey: KEY_A, target: { position: "last" } });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.moved).toBe(true);
      expect(output.blockOrder).toEqual([KEY_B, KEY_C, KEY_A]);
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      const layout = value.layout["Umbraco.BlockList"];
      expect(layout.map((l) => l.contentKey)).toEqual([KEY_B, KEY_C, KEY_A]);
      expect(layout.find((l) => l.contentKey === KEY_A)!.settingsKey).toBe(SETTINGS_KEY_A);
      expect(value.contentData.map((b) => b.key).sort()).toEqual([KEY_A, KEY_B, KEY_C].sort());
      expect(value.settingsData.map((b) => b.key)).toEqual([SETTINGS_KEY_A]);
    });

    it("should move a block before another block", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentKey: KEY_C,
        target: { position: "before", relativeToContentKey: KEY_B }
      });

      // Assert
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_A, KEY_C, KEY_B]);
      expect(output.parentContentKey).toBeNull();
      expect(output.areaKey).toBeNull();
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      expect(value.layout["Umbraco.BlockList"].map((l) => l.contentKey)).toEqual([KEY_A, KEY_C, KEY_B]);
    });

    it("should do nothing and succeed when the block is already at the requested position", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());
      const before = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);

      // Act
      const first = await call({ documentId, propertyAlias: ALIASES.blockList, contentKey: KEY_A, target: { position: "first" } });
      const after = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentKey: KEY_B,
        target: { position: "after", relativeToContentKey: KEY_A }
      });

      // Assert
      expect(createSnapshotResult(first, documentId)).toMatchSnapshot();
      expect(validateStructuredContent(first, moveBlockOutputSchema).moved).toBe(false);
      expect(validateStructuredContent(after, moveBlockOutputSchema).moved).toBe(false);
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockList);
      expect(value.layout).toEqual(before.layout);
    });
  });

  describe("BlockGrid", () => {
    const gridLayoutItem = (contentKey: string, columnSpan: number, areas: TestBlockLayoutItem["areas"] = []): TestBlockLayoutItem =>
      ({ contentKey, columnSpan, rowSpan: 1, areas });

    // Root: [A (container, area: [C, D]), B]
    const gridValue = () => ({
      layout: {
        "Umbraco.BlockGrid": [
          gridLayoutItem(KEY_A, 12, [{ key: DOCUMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6), gridLayoutItem(KEY_D, 4)] }]),
          gridLayoutItem(KEY_B, 6)
        ]
      },
      contentData: [
        block(KEY_A, infra.containerTypeId),
        block(KEY_B, infra.elementTypeId),
        block(KEY_C, infra.elementTypeId),
        block(KEY_D, infra.elementTypeId)
      ],
      settingsData: [],
      expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C), expose(KEY_D)]
    });

    it("should move a root block, keeping its spans and nested areas", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentKey: KEY_B, target: { position: "first" } });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_B, KEY_A]);
      const root = (await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_B, KEY_A]);
      expect(root[0].columnSpan).toBe(6);
      expect(root[1].columnSpan).toBe(12);
      expect(root[1].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_D]);
    });

    it("should move a block within one area", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_D,
        target: { position: "before", relativeToContentKey: KEY_C }
      });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_D, KEY_C]);
      expect(output.parentContentKey).toBe(KEY_A);
      expect(output.areaKey).toBe(DOCUMENT_BLOCK_AREA_KEY);
      const root = (await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_A, KEY_B]);
      const areaItems = root[0].areas[0].items;
      expect(areaItems.map((l) => l.contentKey)).toEqual([KEY_D, KEY_C]);
      expect(areaItems.map((l) => l.columnSpan)).toEqual([4, 6]);
    });

    // Root: [A (container, area: [C, D]), B (container, area: [C])] — C's key appears twice, as
    // left by a copy that kept its nested keys.
    const gridWithDuplicateKey = () => ({
      layout: {
        "Umbraco.BlockGrid": [
          gridLayoutItem(KEY_A, 12, [{ key: DOCUMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6), gridLayoutItem(KEY_D, 4)] }]),
          gridLayoutItem(KEY_B, 12, [{ key: DOCUMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6)] }])
        ]
      },
      contentData: [
        block(KEY_A, infra.containerTypeId),
        block(KEY_B, infra.containerTypeId),
        block(KEY_C, infra.elementTypeId),
        block(KEY_D, infra.elementTypeId),
        block(KEY_C, infra.elementTypeId, "copy")
      ],
      settingsData: [],
      expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C), expose(KEY_D)]
    });

    it("should refuse a contentKey that matches blocks in two areas, moving nothing", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridWithDuplicateKey());
      const before = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockGrid, contentKey: KEY_C, target: { position: "last" } });

      // Assert - rejected, naming both placements, and nothing moved
      expect(result.isError).toBe(true);
      const error = validateErrorResult(result) as { title?: string; matches?: Array<{ parentContentKey: string | null; areaKey: string | null }> };
      expect(error.title).toBe("Ambiguous block key");
      expect(error.matches?.map(m => [m.parentContentKey, m.areaKey])).toEqual([
        [KEY_A, DOCUMENT_BLOCK_AREA_KEY],
        [KEY_B, DOCUMENT_BLOCK_AREA_KEY]
      ]);
      expect(await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).toEqual(before);
    });

    it("should refuse a relativeToContentKey that matches blocks in two areas", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridWithDuplicateKey());
      const before = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_D,
        target: { position: "before", relativeToContentKey: KEY_C }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect((validateErrorResult(result) as { title?: string }).title).toBe("Ambiguous block key");
      expect(await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).toEqual(before);
    });

    it("should refuse a relative block in a different container", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act - C lives in A's area, B at the root
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_C,
        target: { position: "after", relativeToContentKey: KEY_B }
      });

      // Assert - rejected, nothing changed
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      expect(result.isError).toBe(true);
      const root = (await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_A, KEY_B]);
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_D]);
    });
  });

  describe("BlockGrid across containers", () => {
    const gridLayoutItem = (contentKey: string, columnSpan: number, areas: TestBlockLayoutItem["areas"] = []): TestBlockLayoutItem =>
      ({ contentKey, columnSpan, rowSpan: 1, areas });

    // Root: [A (container, area: [C, D]), B, E (container, empty area)]
    const gridValue = () => ({
      layout: {
        "Umbraco.BlockGrid": [
          gridLayoutItem(KEY_A, 12, [{ key: DOCUMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6), gridLayoutItem(KEY_D, 4)] }]),
          gridLayoutItem(KEY_B, 12),
          gridLayoutItem(KEY_E, 12, [{ key: DOCUMENT_BLOCK_AREA_KEY, items: [] }])
        ]
      },
      contentData: [
        block(KEY_A, infra.containerTypeId),
        block(KEY_B, infra.elementTypeId),
        block(KEY_C, infra.elementTypeId),
        block(KEY_D, infra.elementTypeId),
        block(KEY_E, infra.containerTypeId)
      ],
      settingsData: [],
      expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C), expose(KEY_D), expose(KEY_E)]
    });

    const readRoot = async (documentId: string) =>
      (await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid)).layout["Umbraco.BlockGrid"];

    it("should move a root block into another block's area", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_B,
        target: { position: "before", relativeToContentKey: KEY_D, parentContentKey: KEY_A, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.moved).toBe(true);
      expect(output.blockOrder).toEqual([KEY_C, KEY_B, KEY_D]);
      expect(output.parentContentKey).toBe(KEY_A);
      expect(output.areaKey).toBe(DOCUMENT_BLOCK_AREA_KEY);
      const root = await readRoot(documentId);
      expect(root.map((l) => l.contentKey)).toEqual([KEY_A, KEY_E]);
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_B, KEY_D]);
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.blockGrid);
      expect(value.contentData.map((b) => b.key).sort()).toEqual([KEY_A, KEY_B, KEY_C, KEY_D, KEY_E].sort());
    });

    it("should move an area block to the property root, fitting its column span", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act - both null targets the root
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_C,
        target: { position: "last", parentContentKey: null, areaKey: null }
      });

      // Assert - no columnSpanOptions configured, so (as in the backoffice) it takes the full 12 columns
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_A, KEY_B, KEY_E, KEY_C]);
      expect(output.parentContentKey).toBeNull();
      expect(output.areaKey).toBeNull();
      const root = await readRoot(documentId);
      expect(root.map((l) => l.contentKey)).toEqual([KEY_A, KEY_B, KEY_E, KEY_C]);
      expect(root[3].columnSpan).toBe(12);
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_D]);
    });

    it("should move a block from one block's area into another block's area", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_D,
        target: { position: "first", parentContentKey: KEY_E, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_D]);
      expect(output.parentContentKey).toBe(KEY_E);
      const root = await readRoot(documentId);
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C]);
      expect(root[2].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_D]);
    });

    it("should refuse a block type that isn't allowed in the area", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act - the container type has allowInAreas: false
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_E,
        target: { position: "last", parentContentKey: KEY_A, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert - rejected, nothing changed
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Element type not allowed in area");
      expect((await readRoot(documentId)).map((l) => l.contentKey)).toEqual([KEY_A, KEY_B, KEY_E]);
    });

    it("should refuse a move into the block's own area", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_A,
        target: { position: "last", parentContentKey: KEY_A, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Cannot move a block into itself");
    });

    it("should refuse an area that isn't configured on the parent's block type", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act - B is a plain element block with no areas
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_C,
        target: { position: "last", parentContentKey: KEY_B, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Area not found");
    });

    it("should refuse a move into a full area", async () => {
      // Arrange - recreate the infrastructure with the area capped at its current two blocks
      await DocumentBlockTestHelper.cleanup([TEST_DOCUMENT_NAME]);
      infra = await DocumentBlockTestHelper.createInfrastructure({ areaMaxAllowed: 2 });
      const documentId = await createDocument(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_B,
        target: { position: "first", parentContentKey: KEY_A, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Area is full");
      expect((await readRoot(documentId)).map((l) => l.contentKey)).toEqual([KEY_A, KEY_B, KEY_E]);
    });

    it("should refuse an area destination on a BlockList property", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentKey: KEY_A,
        target: { position: "last", parentContentKey: KEY_B, areaKey: DOCUMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Areas not supported");
    });
  });

  describe("RichText", () => {
    const rteValue = () => ({
      markup: `${INTRO_MARKUP}${rteBlock(KEY_A)}<p>Middle</p>${rteBlock(KEY_B)}`,
      blocks: {
        layout: { "Umbraco.RichText": [{ contentKey: KEY_A }, { contentKey: KEY_B }] },
        contentData: [block(KEY_A, infra.elementTypeId), block(KEY_B, infra.elementTypeId)],
        settingsData: [],
        expose: [expose(KEY_A), expose(KEY_B)]
      }
    });

    it("should move a block's markup element before another block and leave the layout as it is", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.richText, rteValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.richText,
        contentKey: KEY_B,
        target: { position: "before", relativeToContentKey: KEY_A }
      });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      expect(validateStructuredContent(result, moveBlockOutputSchema).blockOrder).toEqual([KEY_B, KEY_A]);
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(value.markup.indexOf(KEY_B)).toBeLessThan(value.markup.indexOf(KEY_A));
      expect(value.markup.indexOf("Intro")).toBeLessThan(value.markup.indexOf(KEY_B));
      expect(value.markup.indexOf(KEY_A)).toBeLessThan(value.markup.indexOf("Middle"));
      expect(value.blocks.layout["Umbraco.RichText"].map((l) => l.contentKey)).toEqual([KEY_A, KEY_B]);
    });

    it("should move a block to the start of the markup", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.richText, rteValue());

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.richText, contentKey: KEY_A, target: { position: "first" } });

      // Assert
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.moved).toBe(true);
      expect(output.blockOrder).toEqual([KEY_A, KEY_B]);
      const value = await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.richText);
      expect(value.markup.indexOf(KEY_A)).toBeLessThan(value.markup.indexOf("Intro"));
    });
  });

  describe("culture-variant property", () => {
    it("should move a block in one culture's value only, leaving the other culture's order untouched", async () => {
      // Arrange - a culture-variant BlockList property; each culture holds its own [A, B, C]
      const { variantElementTypeId, variantDocTypeId } = await DocumentBlockTestHelper.createVariantInfrastructure();
      const cultureValue = () => ({
        layout: { "Umbraco.BlockList": [{ contentKey: KEY_A }, { contentKey: KEY_B }, { contentKey: KEY_C }] },
        contentData: [block(KEY_A, variantElementTypeId), block(KEY_B, variantElementTypeId), block(KEY_C, variantElementTypeId)],
        settingsData: [],
        expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C)]
      });
      const documentId = (await new DocumentBuilder()
        .withDocumentType(variantDocTypeId)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME, DEFAULT_CULTURE)
        .withVariant(TEST_VARIANT_DOCUMENT_NAME_DA, SECOND_CULTURE)
        .withValue(ALIASES.cultureVariantBlockList, cultureValue(), DEFAULT_CULTURE)
        .withValue(ALIASES.cultureVariantBlockList, cultureValue(), SECOND_CULTURE)
        .create()).getId();
      const layoutOrder = async (culture: string) =>
        (await DocumentBlockTestHelper.getPropertyValue(documentId, ALIASES.cultureVariantBlockList, culture))
          .layout["Umbraco.BlockList"].map((l) => l.contentKey);
      expect(await layoutOrder(DEFAULT_CULTURE)).toEqual([KEY_A, KEY_B, KEY_C]);
      expect(await layoutOrder(SECOND_CULTURE)).toEqual([KEY_A, KEY_B, KEY_C]);

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.cultureVariantBlockList,
        culture: SECOND_CULTURE,
        contentKey: KEY_A,
        target: { position: "last" }
      });

      // Assert - only the targeted culture's order changed
      const output = validateStructuredContent(result, moveBlockOutputSchema);
      expect(output.moved).toBe(true);
      expect(output.blockOrder).toEqual([KEY_B, KEY_C, KEY_A]);
      expect(await layoutOrder(SECOND_CULTURE)).toEqual([KEY_B, KEY_C, KEY_A]);
      expect(await layoutOrder(DEFAULT_CULTURE)).toEqual([KEY_A, KEY_B, KEY_C]);
    });
  });

  describe("errors", () => {
    it("should return an error for an unknown contentKey", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.blockList, contentKey: MISSING_KEY, target: { position: "first" } });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain(`No block with contentKey '${MISSING_KEY}'`);
    });

    it("should return an error for an unknown relativeToContentKey", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        contentKey: KEY_A,
        target: { position: "after", relativeToContentKey: MISSING_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Relative block not found");
    });

    it("should return an error for a property that is not a block editor", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.text, "Just text");

      // Act
      const result = await call({ documentId, propertyAlias: ALIASES.text, contentKey: KEY_A, target: { position: "first" } });

      // Assert
      expect(createSnapshotResult(result, documentId)).toMatchSnapshot();
      expect(result.isError).toBe(true);
    });

    it("should return an error for a culture on an invariant property", async () => {
      // Arrange
      const documentId = await createDocument(ALIASES.blockList, blockListValue());

      // Act
      const result = await call({
        documentId,
        propertyAlias: ALIASES.blockList,
        culture: DEFAULT_CULTURE,
        contentKey: KEY_A,
        target: { position: "last" }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Invalid culture/segment");
    });

    it("should handle a non-existent document", async () => {
      // Act
      const result = await call({ documentId: BLANK_UUID, propertyAlias: ALIASES.blockList, contentKey: KEY_A, target: { position: "first" } });

      // Assert
      expect(result).toMatchSnapshot();
    });
  });
});
