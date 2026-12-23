import MoveElementBlockTool, { moveElementBlockOutputSchema } from "../put/move-element-block.js";
import {
  ElementBlockTestHelper,
  ELEMENT_BLOCK_AREA_KEY,
  ELEMENT_BLOCK_PROPERTY_ALIASES as ALIASES,
  type ElementBlockInfrastructure
} from "./helpers/element-block-test-helper.js";
import { BLANK_UUID } from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateStructuredContent,
  validateErrorResult,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_ELEMENT_NAME = "_Test Move Element Block";
const KEY_A = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e01";
const KEY_B = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e02";
const KEY_C = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e03";
const KEY_D = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e04";
const SETTINGS_KEY_A = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e05";
const MISSING_KEY = "9d5f2b3c-4e6a-4b7c-8d9e-0f1a2b3c4e06";

type MoveElementBlockArgs = Parameters<typeof MoveElementBlockTool.handler>[0];

// Minimal shapes of the stored block values read back in the assertions.
type LayoutItem = { contentKey: string; settingsKey?: string; areas: { items: LayoutItem[] }[] };
type BlockStoredValue = { layout: Record<string, LayoutItem[]>; settingsData: { key: string }[] };
type RichTextStoredValue = { markup: string; blocks: { layout: Record<string, LayoutItem[]> } };
type GridArea = { key: string; items: GridLayoutItem[] };
type GridLayoutItem = { contentKey: string; columnSpan: number; rowSpan: number; areas: GridArea[] };

const rteBlock = (key: string) => `<umb-rte-block data-content-key="${key}"><!--Umbraco-Block--></umb-rte-block>`;

describe("move-element-block", () => {
  setupTestEnvironment();

  let infra: ElementBlockInfrastructure;

  beforeEach(async () => {
    await ElementBlockTestHelper.cleanup([TEST_ELEMENT_NAME]);
    infra = await ElementBlockTestHelper.createInfrastructure();
  });

  afterEach(async () => {
    await ElementBlockTestHelper.cleanup([TEST_ELEMENT_NAME]);
  });

  const call = (args: Omit<MoveElementBlockArgs, "culture" | "segment">) =>
    MoveElementBlockTool.handler(
      { culture: null, segment: null, ...args },
      createMockRequestHandlerExtra()
    );

  const createElement = (alias: string, value: unknown) =>
    ElementBlockTestHelper.createElementWithValue(TEST_ELEMENT_NAME, infra.elementTypeId, alias, value);

  const block = (key: string, contentTypeKey: string) =>
    ({ key, contentTypeKey, values: [{ alias: "title", culture: null, segment: null, value: key }] });
  const expose = (key: string) => ({ contentKey: key, culture: null, segment: null });

  const blockListValue = () => ({
    layout: { "Umbraco.BlockList": [{ contentKey: KEY_A, settingsKey: SETTINGS_KEY_A }, { contentKey: KEY_B }, { contentKey: KEY_C }] },
    contentData: [block(KEY_A, infra.blockElementTypeId), block(KEY_B, infra.blockElementTypeId), block(KEY_C, infra.blockElementTypeId)],
    settingsData: [{ key: SETTINGS_KEY_A, contentTypeKey: infra.settingsTypeId, values: [] }],
    expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C)]
  });

  it("should move a BlockList block after another, keeping its settings paired", async () => {
    // Arrange
    const elementId = await createElement(ALIASES.blockList, blockListValue());

    // Act
    const result = await call({
      elementId,
      propertyAlias: ALIASES.blockList,
      contentKey: KEY_A,
      target: { position: "after", relativeToContentKey: KEY_B }
    });

    // Assert
    expect(createSnapshotResult(result, elementId)).toMatchSnapshot();
    expect(validateStructuredContent(result, moveElementBlockOutputSchema).blockOrder).toEqual([KEY_B, KEY_A, KEY_C]);
    const value = await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockList) as BlockStoredValue;
    const layout = value.layout["Umbraco.BlockList"];
    expect(layout.map((l) => l.contentKey)).toEqual([KEY_B, KEY_A, KEY_C]);
    expect(layout.find((l) => l.contentKey === KEY_A)!.settingsKey).toBe(SETTINGS_KEY_A);
    expect(value.settingsData.map((b) => b.key)).toEqual([SETTINGS_KEY_A]);
  });

  it("should succeed without changes when the block is already in place", async () => {
    // Arrange
    const elementId = await createElement(ALIASES.blockList, blockListValue());

    // Act
    const result = await call({ elementId, propertyAlias: ALIASES.blockList, contentKey: KEY_C, target: { position: "last" } });

    // Assert
    const output = validateStructuredContent(result, moveElementBlockOutputSchema);
    expect(output.moved).toBe(false);
    expect(output.blockOrder).toEqual([KEY_A, KEY_B, KEY_C]);
  });

  describe("BlockGrid", () => {
    const gridLayoutItem = (contentKey: string, columnSpan: number, areas: GridArea[] = []): GridLayoutItem =>
      ({ contentKey, columnSpan, rowSpan: 1, areas });

    // Root: [A (container, area: [C, D]), B]
    const gridValue = () => ({
      layout: {
        "Umbraco.BlockGrid": [
          gridLayoutItem(KEY_A, 12, [{ key: ELEMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6), gridLayoutItem(KEY_D, 4)] }]),
          gridLayoutItem(KEY_B, 6)
        ]
      },
      contentData: [
        block(KEY_A, infra.containerTypeId),
        block(KEY_B, infra.blockElementTypeId),
        block(KEY_C, infra.blockElementTypeId),
        block(KEY_D, infra.blockElementTypeId)
      ],
      settingsData: [],
      expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C), expose(KEY_D)]
    });

    it("should move a root block", async () => {
      // Arrange
      const elementId = await createElement(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({ elementId, propertyAlias: ALIASES.blockGrid, contentKey: KEY_A, target: { position: "last" } });

      // Assert
      expect(validateStructuredContent(result, moveElementBlockOutputSchema).blockOrder).toEqual([KEY_B, KEY_A]);
      const root = (await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid) as BlockStoredValue).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_B, KEY_A]);
      expect(root[1].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_D]);
    });

    it("should move a block within one area", async () => {
      // Arrange
      const elementId = await createElement(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({ elementId, propertyAlias: ALIASES.blockGrid, contentKey: KEY_C, target: { position: "last" } });

      // Assert
      expect(createSnapshotResult(result, elementId)).toMatchSnapshot();
      const output = validateStructuredContent(result, moveElementBlockOutputSchema);
      expect(output.blockOrder).toEqual([KEY_D, KEY_C]);
      expect(output.areaKey).toBe(ELEMENT_BLOCK_AREA_KEY);
      const root = (await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid) as BlockStoredValue).layout["Umbraco.BlockGrid"];
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_D, KEY_C]);
    });

    it("should move a root block into an area and back out to the root", async () => {
      // Arrange
      const elementId = await createElement(ALIASES.blockGrid, gridValue());

      // Act - into A's area, after C
      const into = await call({
        elementId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_B,
        target: { position: "after", relativeToContentKey: KEY_C, parentContentKey: KEY_A, areaKey: ELEMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(createSnapshotResult(into, elementId)).toMatchSnapshot();
      const intoOutput = validateStructuredContent(into, moveElementBlockOutputSchema);
      expect(intoOutput.blockOrder).toEqual([KEY_C, KEY_B, KEY_D]);
      expect(intoOutput.parentContentKey).toBe(KEY_A);
      expect(intoOutput.areaKey).toBe(ELEMENT_BLOCK_AREA_KEY);
      let root = (await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid) as { layout: Record<string, GridLayoutItem[]> }).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_A]);
      expect(root[0].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_B, KEY_D]);

      // Act - back to the root, first
      const out = await call({
        elementId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_B,
        target: { position: "first", parentContentKey: null, areaKey: null }
      });

      // Assert
      const outOutput = validateStructuredContent(out, moveElementBlockOutputSchema);
      expect(outOutput.blockOrder).toEqual([KEY_B, KEY_A]);
      expect(outOutput.parentContentKey).toBeNull();
      root = (await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid) as { layout: Record<string, GridLayoutItem[]> }).layout["Umbraco.BlockGrid"];
      expect(root.map((l) => l.contentKey)).toEqual([KEY_B, KEY_A]);
      expect(root[1].areas[0].items.map((l) => l.contentKey)).toEqual([KEY_C, KEY_D]);
    });

    it("should refuse a move into the block's own area", async () => {
      // Arrange
      const elementId = await createElement(ALIASES.blockGrid, gridValue());

      // Act
      const result = await call({
        elementId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_A,
        target: { position: "last", parentContentKey: KEY_A, areaKey: ELEMENT_BLOCK_AREA_KEY }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Cannot move a block into itself");
    });

    it("should refuse a relative block in a different container", async () => {
      // Arrange
      const elementId = await createElement(ALIASES.blockGrid, gridValue());

      // Act - B is at the root, D in A's area
      const result = await call({
        elementId,
        propertyAlias: ALIASES.blockGrid,
        contentKey: KEY_B,
        target: { position: "before", relativeToContentKey: KEY_D }
      });

      // Assert
      expect(result.isError).toBe(true);
      expect(JSON.stringify(validateErrorResult(result))).toContain("Target in a different container");
    });

    it("should refuse a contentKey that matches blocks in two areas, moving nothing", async () => {
      // Arrange - Root: [A (area: [C, D]), B (area: [C])]; C's key appears twice
      const elementId = await createElement(ALIASES.blockGrid, {
        layout: {
          "Umbraco.BlockGrid": [
            gridLayoutItem(KEY_A, 12, [{ key: ELEMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6), gridLayoutItem(KEY_D, 4)] }]),
            gridLayoutItem(KEY_B, 12, [{ key: ELEMENT_BLOCK_AREA_KEY, items: [gridLayoutItem(KEY_C, 6)] }])
          ]
        },
        contentData: [
          block(KEY_A, infra.containerTypeId),
          block(KEY_B, infra.containerTypeId),
          block(KEY_C, infra.blockElementTypeId),
          block(KEY_D, infra.blockElementTypeId),
          block(KEY_C, infra.blockElementTypeId)
        ],
        settingsData: [],
        expose: [expose(KEY_A), expose(KEY_B), expose(KEY_C), expose(KEY_D)]
      });
      const before = await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid);

      // Act
      const result = await call({ elementId, propertyAlias: ALIASES.blockGrid, contentKey: KEY_C, target: { position: "last" } });

      // Assert - rejected, naming both placements, and nothing moved
      expect(result.isError).toBe(true);
      const error = validateErrorResult(result) as { title?: string; matches?: Array<{ parentContentKey: string | null; areaKey: string | null }> };
      expect(error.title).toBe("Ambiguous block key");
      expect(error.matches?.map(m => [m.parentContentKey, m.areaKey])).toEqual([
        [KEY_A, ELEMENT_BLOCK_AREA_KEY],
        [KEY_B, ELEMENT_BLOCK_AREA_KEY]
      ]);
      expect(await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.blockGrid)).toEqual(before);
    });
  });

  it("should move a RichText block to the end of the markup and leave the layout as it is", async () => {
    // Arrange
    const elementId = await createElement(ALIASES.richText, {
      markup: `${rteBlock(KEY_A)}<p>Text</p>${rteBlock(KEY_B)}`,
      blocks: {
        layout: { "Umbraco.RichText": [{ contentKey: KEY_A }, { contentKey: KEY_B }] },
        contentData: [block(KEY_A, infra.blockElementTypeId), block(KEY_B, infra.blockElementTypeId)],
        settingsData: [],
        expose: [expose(KEY_A), expose(KEY_B)]
      }
    });

    // Act
    const result = await call({ elementId, propertyAlias: ALIASES.richText, contentKey: KEY_A, target: { position: "last" } });

    // Assert
    expect(createSnapshotResult(result, elementId)).toMatchSnapshot();
    expect(validateStructuredContent(result, moveElementBlockOutputSchema).blockOrder).toEqual([KEY_B, KEY_A]);
    const value = await ElementBlockTestHelper.getPropertyValue(elementId, ALIASES.richText) as RichTextStoredValue;
    expect(value.markup.indexOf("Text")).toBeLessThan(value.markup.indexOf(KEY_B));
    expect(value.markup.indexOf(KEY_B)).toBeLessThan(value.markup.indexOf(KEY_A));
    expect(value.blocks.layout["Umbraco.RichText"].map((l) => l.contentKey)).toEqual([KEY_A, KEY_B]);
  });

  it("should return an error for an unknown contentKey", async () => {
    // Arrange
    const elementId = await createElement(ALIASES.blockList, blockListValue());

    // Act
    const result = await call({ elementId, propertyAlias: ALIASES.blockList, contentKey: MISSING_KEY, target: { position: "first" } });

    // Assert
    expect(result.isError).toBe(true);
    expect(JSON.stringify(validateErrorResult(result))).toContain(`No block with contentKey '${MISSING_KEY}'`);
  });

  it("should return an error for a property that is not a block editor", async () => {
    // Arrange
    const elementId = await createElement(ALIASES.text, "Just text");

    // Act
    const result = await call({ elementId, propertyAlias: ALIASES.text, contentKey: KEY_A, target: { position: "first" } });

    // Assert
    expect(result.isError).toBe(true);
    expect(JSON.stringify(validateErrorResult(result))).toContain("Not a block property");
  });

  it("should handle a non-existent element", async () => {
    // Act
    const result = await call({ elementId: BLANK_UUID, propertyAlias: ALIASES.blockList, contentKey: KEY_A, target: { position: "first" } });

    // Assert
    expect(result).toMatchSnapshot();
  });
});
