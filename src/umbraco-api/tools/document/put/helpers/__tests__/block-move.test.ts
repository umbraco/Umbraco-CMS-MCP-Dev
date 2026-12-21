import { ToolValidationError } from "@umbraco-cms/mcp-server-sdk";
import {
  fitColumnSpan,
  fitRowSpan,
  getRteMarkupBlockOrder,
  moveBlock,
  moveGridBlockToContainer,
  moveLayoutBlock,
  moveRichTextBlock,
  reorderKeys,
  type GridMoveOptions
} from "../block-move.js";
import type { BlockGridAreaConfiguration, BlockLayoutItem, BlockTypeConfiguration } from "../block-builder.js";
import type { BlockPropertyContext } from "../document-block-context.js";

const KEY_A = "aaaaaaaa-0000-0000-0000-000000000001";
const KEY_B = "bbbbbbbb-0000-0000-0000-000000000002";
const KEY_C = "cccccccc-0000-0000-0000-000000000003";
const KEY_D = "dddddddd-0000-0000-0000-000000000004";
const SETTINGS_KEY = "eeeeeeee-0000-0000-0000-000000000005";
const AREA_KEY = "11111111-0000-0000-0000-000000000006";
const MISSING_KEY = "99999999-0000-0000-0000-000000000009";
const KEY_E = "eeeeeeee-0000-0000-0000-00000000000e";
const AREA_KEY_2 = "22222222-0000-0000-0000-000000000007";
const ELEMENT_TYPE = "e1e1e1e1-0000-0000-0000-000000000001";
const CONTAINER_TYPE = "c0c0c0c0-0000-0000-0000-000000000002";
const NESTABLE_CONTAINER_TYPE = "c1c1c1c1-0000-0000-0000-000000000003";
const OTHER_TYPE = "0e0e0e0e-0000-0000-0000-000000000004";
const GROUP_KEY = "61616161-0000-0000-0000-000000000005";
const PROPERTY = "content";

const rteBlock = (key: string) => `<umb-rte-block data-content-key="${key}"><!--Umbraco-Block--></umb-rte-block>`;
const rteInline = (key: string) => `<umb-rte-block-inline data-content-key="${key}"><!--Umbraco-Block--></umb-rte-block-inline>`;

const expectValidationError = (fn: () => unknown, text: string) => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ToolValidationError);
    expect(JSON.stringify((error as ToolValidationError).toProblemDetails())).toContain(text);
    return;
  }
  throw new Error("Expected a ToolValidationError");
};

describe("block-move helpers", () => {
  describe("reorderKeys", () => {
    const order = [KEY_A, KEY_B, KEY_C];

    it("should move to first and last", () => {
      expect(reorderKeys(order, KEY_C, { position: "first" })).toEqual([KEY_C, KEY_A, KEY_B]);
      expect(reorderKeys(order, KEY_A, { position: "last" })).toEqual([KEY_B, KEY_C, KEY_A]);
    });

    it("should move before and after a relative key", () => {
      expect(reorderKeys(order, KEY_C, { position: "before", relativeToContentKey: KEY_A })).toEqual([KEY_C, KEY_A, KEY_B]);
      expect(reorderKeys(order, KEY_A, { position: "after", relativeToContentKey: KEY_B })).toEqual([KEY_B, KEY_A, KEY_C]);
    });

    it("should leave the order unchanged when moving relative to itself", () => {
      expect(reorderKeys(order, KEY_B, { position: "before", relativeToContentKey: KEY_B })).toEqual(order);
    });
  });

  describe("moveLayoutBlock", () => {
    const listLayout = (): BlockLayoutItem[] => [
      { contentKey: KEY_A, settingsKey: SETTINGS_KEY },
      { contentKey: KEY_B },
      { contentKey: KEY_C }
    ];

    it("should move the whole layout entry, keeping its settingsKey", () => {
      const layout = listLayout();
      const result = moveLayoutBlock(layout, KEY_A, { position: "last" }, PROPERTY);
      expect(result).toEqual({ moved: true, blockOrder: [KEY_B, KEY_C, KEY_A], parentContentKey: null, areaKey: null });
      expect(layout[2]).toEqual({ contentKey: KEY_A, settingsKey: SETTINGS_KEY });
    });

    it("should report no move when already in place", () => {
      const layout = listLayout();
      expect(moveLayoutBlock(layout, KEY_A, { position: "first" }, PROPERTY).moved).toBe(false);
      expect(moveLayoutBlock(layout, KEY_C, { position: "after", relativeToContentKey: KEY_B }, PROPERTY).moved).toBe(false);
      expect(layout.map(l => l.contentKey)).toEqual([KEY_A, KEY_B, KEY_C]);
    });

    it("should throw for an unknown block or relative block", () => {
      expectValidationError(() => moveLayoutBlock(listLayout(), MISSING_KEY, { position: "first" }, PROPERTY), "Block not found");
      expectValidationError(
        () => moveLayoutBlock(listLayout(), KEY_A, { position: "before", relativeToContentKey: MISSING_KEY }, PROPERTY),
        "Relative block not found"
      );
    });

    describe("BlockGrid", () => {
      const gridLayout = (): BlockLayoutItem[] => [
        {
          contentKey: KEY_A,
          columnSpan: 12,
          rowSpan: 1,
          areas: [{ key: AREA_KEY, items: [{ contentKey: KEY_C, columnSpan: 6, rowSpan: 1 }, { contentKey: KEY_D, columnSpan: 4, rowSpan: 2 }] }]
        },
        { contentKey: KEY_B, columnSpan: 6, rowSpan: 1 }
      ];

      it("should move within an area, keeping spans", () => {
        const layout = gridLayout();
        const result = moveLayoutBlock(layout, KEY_D, { position: "first" }, PROPERTY);
        expect(result).toEqual({ moved: true, blockOrder: [KEY_D, KEY_C], parentContentKey: KEY_A, areaKey: AREA_KEY });
        expect(layout[0].areas![0].items).toEqual([
          { contentKey: KEY_D, columnSpan: 4, rowSpan: 2 },
          { contentKey: KEY_C, columnSpan: 6, rowSpan: 1 }
        ]);
      });

      it("should move a root block with its nested areas", () => {
        const layout = gridLayout();
        moveLayoutBlock(layout, KEY_A, { position: "after", relativeToContentKey: KEY_B }, PROPERTY);
        expect(layout.map(l => l.contentKey)).toEqual([KEY_B, KEY_A]);
        expect(layout[1].areas![0].items.map(l => l.contentKey)).toEqual([KEY_C, KEY_D]);
      });

      it("should refuse a relative block in another container", () => {
        expectValidationError(
          () => moveLayoutBlock(gridLayout(), KEY_B, { position: "before", relativeToContentKey: KEY_C }, PROPERTY),
          "Target in a different container"
        );
        expectValidationError(
          () => moveLayoutBlock(gridLayout(), KEY_C, { position: "after", relativeToContentKey: KEY_B }, PROPERTY),
          "Target in a different container"
        );
      });
    });
  });

  describe("fitColumnSpan / fitRowSpan", () => {
    it("should take the full container width when no options are configured", () => {
      expect(fitColumnSpan(6, [], 12)).toBe(12);
      expect(fitColumnSpan(12, undefined, 6)).toBe(6);
    });

    it("should take the closest option that fits, ties going to the smaller", () => {
      const options = [{ columnSpan: 4 }, { columnSpan: 8 }, { columnSpan: 12 }];
      expect(fitColumnSpan(12, options, 6)).toBe(4);
      expect(fitColumnSpan(6, options, 12)).toBe(4);
      expect(fitColumnSpan(7, options, 12)).toBe(8);
      expect(fitColumnSpan(8, options, 12)).toBe(8);
    });

    it("should fall back to the container width when no option fits", () => {
      expect(fitColumnSpan(12, [{ columnSpan: 12 }], 6)).toBe(6);
    });

    it("should clamp the row span to the block type's range", () => {
      expect(fitRowSpan(3, { contentElementTypeKey: ELEMENT_TYPE })).toBe(1);
      expect(fitRowSpan(3, { contentElementTypeKey: ELEMENT_TYPE, rowMinSpan: 1, rowMaxSpan: 2 })).toBe(2);
      expect(fitRowSpan(undefined, { contentElementTypeKey: ELEMENT_TYPE, rowMinSpan: 2, rowMaxSpan: 4 })).toBe(2);
    });
  });

  describe("moveGridBlockToContainer", () => {
    // Root: [A (container, areas: AREA [C, D], AREA_2 []), B, E (nestable container, area AREA [])]
    const gridLayout = (): BlockLayoutItem[] => [
      {
        contentKey: KEY_A,
        columnSpan: 12,
        rowSpan: 1,
        areas: [
          { key: AREA_KEY, items: [{ contentKey: KEY_C, columnSpan: 12, rowSpan: 1 }, { contentKey: KEY_D, columnSpan: 4, rowSpan: 2 }] },
          { key: AREA_KEY_2, items: [] }
        ]
      },
      { contentKey: KEY_B, columnSpan: 12, rowSpan: 1, settingsKey: SETTINGS_KEY },
      { contentKey: KEY_E, columnSpan: 12, rowSpan: 1, areas: [] }
    ];

    const area = (key: string, overrides: Partial<BlockGridAreaConfiguration> = {}): BlockGridAreaConfiguration =>
      ({ key, alias: key === AREA_KEY ? "main" : "side", columnSpan: 12, rowSpan: 1, minAllowed: 0, maxAllowed: null, specifiedAllowance: [], ...overrides });

    const gridOptions = (
      overrides: { area?: Partial<BlockGridAreaConfiguration>; element?: Partial<BlockTypeConfiguration>; grid?: Partial<GridMoveOptions> } = {}
    ): GridMoveOptions => {
      const types: Record<string, string> = {
        [KEY_A]: CONTAINER_TYPE,
        [KEY_B]: ELEMENT_TYPE,
        [KEY_C]: ELEMENT_TYPE,
        [KEY_D]: ELEMENT_TYPE,
        [KEY_E]: NESTABLE_CONTAINER_TYPE
      };
      return {
        blockConfigs: [
          { contentElementTypeKey: ELEMENT_TYPE, allowAtRoot: true, allowInAreas: true, rowMinSpan: 1, rowMaxSpan: 2, ...overrides.element },
          { contentElementTypeKey: CONTAINER_TYPE, allowAtRoot: true, allowInAreas: false, areas: [area(AREA_KEY, overrides.area), area(AREA_KEY_2, { columnSpan: 6 })] },
          { contentElementTypeKey: NESTABLE_CONTAINER_TYPE, allowAtRoot: true, allowInAreas: true, areas: [area(AREA_KEY)] },
          { contentElementTypeKey: OTHER_TYPE, groupKey: GROUP_KEY, allowInAreas: true }
        ],
        gridColumns: 12,
        rootMaxAllowed: null,
        contentTypeKeyOf: key => types[key],
        ...overrides.grid
      };
    };

    it("should move a root block into an area, keeping the whole layout entry", () => {
      const layout = gridLayout();
      const result = moveGridBlockToContainer(
        layout, KEY_B, { position: "before", relativeToContentKey: KEY_D, parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions()
      );
      expect(result).toEqual({ moved: true, blockOrder: [KEY_C, KEY_B, KEY_D], parentContentKey: KEY_A, areaKey: AREA_KEY });
      expect(layout.map(l => l.contentKey)).toEqual([KEY_A, KEY_E]);
      expect(layout[0].areas![0].items[1]).toEqual({ contentKey: KEY_B, columnSpan: 12, rowSpan: 1, settingsKey: SETTINGS_KEY });
    });

    it("should move an area block to the property root", () => {
      const layout = gridLayout();
      const result = moveGridBlockToContainer(
        layout, KEY_D, { position: "first", parentContentKey: null, areaKey: null }, PROPERTY, gridOptions()
      );
      expect(result).toEqual({ moved: true, blockOrder: [KEY_D, KEY_A, KEY_B, KEY_E], parentContentKey: null, areaKey: null });
      expect(layout[1].areas![0].items.map(l => l.contentKey)).toEqual([KEY_C]);
      // No columnSpanOptions: the block takes the full width of its new container, as in the backoffice.
      expect(layout[0]).toEqual({ contentKey: KEY_D, columnSpan: 12, rowSpan: 2 });
    });

    it("should move a block to another area of the same parent, and to another parent's area (creating the area entry)", () => {
      const layout = gridLayout();
      const toSide = moveGridBlockToContainer(
        layout, KEY_C, { position: "last", parentContentKey: KEY_A, areaKey: AREA_KEY_2 }, PROPERTY, gridOptions()
      );
      expect(toSide.blockOrder).toEqual([KEY_C]);
      expect(layout[0].areas![1].items[0].columnSpan).toBe(6);

      const toOtherParent = moveGridBlockToContainer(
        layout, KEY_D, { position: "last", parentContentKey: KEY_E, areaKey: AREA_KEY }, PROPERTY, gridOptions()
      );
      expect(toOtherParent).toEqual({ moved: true, blockOrder: [KEY_D], parentContentKey: KEY_E, areaKey: AREA_KEY });
      expect(layout[0].areas![0].items).toEqual([]);
      expect(layout[2].areas).toEqual([{ key: AREA_KEY, items: [{ contentKey: KEY_D, columnSpan: 12, rowSpan: 2 }] }]);
    });

    it("should move a block with its nested areas into another block's area", () => {
      const layout = gridLayout();
      layout[2].areas = [{ key: AREA_KEY, items: [{ contentKey: KEY_D, columnSpan: 12, rowSpan: 1 }] }];
      layout[0].areas![0].items = [{ contentKey: KEY_C, columnSpan: 12, rowSpan: 1 }];
      moveGridBlockToContainer(layout, KEY_E, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions());
      const moved = layout[0].areas![0].items[0];
      expect(moved.contentKey).toBe(KEY_E);
      expect(moved.areas).toEqual([{ key: AREA_KEY, items: [{ contentKey: KEY_D, columnSpan: 12, rowSpan: 1 }] }]);
    });

    it("should fit the column span to the closest allowed option for the destination", () => {
      const layout = gridLayout();
      moveGridBlockToContainer(
        layout, KEY_B, { position: "last", parentContentKey: KEY_A, areaKey: AREA_KEY_2 }, PROPERTY,
        gridOptions({ element: { columnSpanOptions: [{ columnSpan: 3 }, { columnSpan: 6 }, { columnSpan: 12 }] } })
      );
      expect(layout[0].areas![1].items[0].columnSpan).toBe(6);
    });

    it("should behave as a plain reorder when the destination is the block's own container", () => {
      const layout = gridLayout();
      const result = moveGridBlockToContainer(
        layout, KEY_D, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions()
      );
      expect(result).toEqual({ moved: true, blockOrder: [KEY_D, KEY_C], parentContentKey: KEY_A, areaKey: AREA_KEY });
      expect(layout[0].areas![0].items[0]).toEqual({ contentKey: KEY_D, columnSpan: 4, rowSpan: 2 });
      expect(moveGridBlockToContainer(layout, KEY_B, { position: "after", relativeToContentKey: KEY_A, parentContentKey: null, areaKey: null }, PROPERTY, gridOptions()).moved).toBe(false);
    });

    it("should refuse an incomplete destination", () => {
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: KEY_A }, PROPERTY, gridOptions()),
        "Incomplete destination"
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: null, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Incomplete destination"
      );
    });

    it("should refuse an unknown parent or area", () => {
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: MISSING_KEY, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Parent block not found"
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_C, { position: "first", parentContentKey: KEY_B, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Area not found"
      );
    });

    it("should refuse a move into the block's own area or a descendant's area", () => {
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_A, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Cannot move a block into itself"
      );
      const layout = gridLayout();
      layout[2].areas = [{ key: AREA_KEY, items: [{ contentKey: KEY_D, columnSpan: 12, rowSpan: 1, areas: [] }] }];
      layout[0].areas![0].items = [];
      expectValidationError(
        () => moveGridBlockToContainer(layout, KEY_E, { position: "first", parentContentKey: KEY_D, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Cannot move a block into itself"
      );
    });

    it("should refuse a block type that isn't allowed in the destination", () => {
      // The container type has allowInAreas: false.
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_A, { position: "first", parentContentKey: KEY_E, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Element type not allowed in area"
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY,
          gridOptions({ area: { specifiedAllowance: [{ elementTypeKey: OTHER_TYPE }] } })),
        "Element type not allowed in area"
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_C, { position: "first", parentContentKey: null, areaKey: null }, PROPERTY,
          gridOptions({ element: { allowAtRoot: false } })),
        "Element type not allowed at root"
      );
    });

    it("should refuse a destination at its maxAllowed", () => {
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY,
          gridOptions({ area: { maxAllowed: 2 } })),
        "allows at most 2 block(s)"
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY,
          gridOptions({ area: { specifiedAllowance: [{ elementTypeKey: ELEMENT_TYPE, maxAllowed: 2 }] } })),
        `allows at most 2 block(s) of element type '${ELEMENT_TYPE}'`
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_B, { position: "first", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY,
          gridOptions({ element: { groupKey: GROUP_KEY }, area: { specifiedAllowance: [{ groupKey: GROUP_KEY, maxAllowed: 2 }] } })),
        `of block group '${GROUP_KEY}'`
      );
      expectValidationError(
        () => moveGridBlockToContainer(gridLayout(), KEY_C, { position: "first", parentContentKey: null, areaKey: null }, PROPERTY,
          gridOptions({ grid: { rootMaxAllowed: 3 } })),
        "Property is full"
      );
    });

    it("should allow a specifiedAllowance rule with room left", () => {
      const layout = gridLayout();
      const result = moveGridBlockToContainer(layout, KEY_B, { position: "last", parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY,
        gridOptions({ area: { specifiedAllowance: [{ elementTypeKey: ELEMENT_TYPE, maxAllowed: 3 }] } }));
      expect(result.blockOrder).toEqual([KEY_C, KEY_D, KEY_B]);
    });

    it("should refuse a relative block outside the destination, leaving the layout untouched", () => {
      const layout = gridLayout();
      expectValidationError(
        () => moveGridBlockToContainer(layout, KEY_B, { position: "after", relativeToContentKey: KEY_E, parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Relative block not in destination"
      );
      expectValidationError(
        () => moveGridBlockToContainer(layout, KEY_B, { position: "after", relativeToContentKey: MISSING_KEY, parentContentKey: KEY_A, areaKey: AREA_KEY }, PROPERTY, gridOptions()),
        "Relative block not found"
      );
      expect(layout).toEqual(gridLayout());
    });
  });

  describe("RichText", () => {
    const rteValue = (markup: string) => ({ markup });
    const layoutFor = (...keys: string[]): BlockLayoutItem[] => keys.map(contentKey => ({ contentKey }));

    it("should read block order from markup", () => {
      expect(getRteMarkupBlockOrder(`<p>x</p>${rteBlock(KEY_B)}<p>${rteInline(KEY_A)}</p>`)).toEqual([KEY_B, KEY_A]);
    });

    it("should move a block element before another and leave the layout as it is", () => {
      const value = rteValue(`<p>Intro</p>${rteBlock(KEY_A)}<p>Middle</p>${rteBlock(KEY_B)}`);
      const layout = layoutFor(KEY_A, KEY_B);
      const result = moveRichTextBlock(value, layout, KEY_B, { position: "before", relativeToContentKey: KEY_A }, PROPERTY);
      expect(result.moved).toBe(true);
      expect(result.blockOrder).toEqual([KEY_B, KEY_A]);
      expect(value.markup).toBe(`<p>Intro</p>${rteBlock(KEY_B)}${rteBlock(KEY_A)}<p>Middle</p>`);
      expect(layout.map(l => l.contentKey)).toEqual([KEY_A, KEY_B]);
    });

    it("should report moved: false when the markup is in place, even if the layout order differs", () => {
      const markup = `${rteBlock(KEY_A)}${rteBlock(KEY_B)}`;
      const value = rteValue(markup);
      const layout = layoutFor(KEY_B, KEY_A);
      const result = moveRichTextBlock(value, layout, KEY_B, { position: "after", relativeToContentKey: KEY_A }, PROPERTY);
      expect(result.moved).toBe(false);
      expect(value.markup).toBe(markup);
      expect(layout.map(l => l.contentKey)).toEqual([KEY_B, KEY_A]);
    });

    it("should refuse to put a block-level block next to an inline block in running text", () => {
      const markup = `${rteBlock(KEY_A)}<p>Hello ${rteInline(KEY_B)} world</p>`;
      for (const position of ["before", "after"] as const) {
        const value = rteValue(markup);
        expectValidationError(
          () => moveRichTextBlock(value, layoutFor(KEY_A, KEY_B), KEY_A, { position, relativeToContentKey: KEY_B }, PROPERTY),
          "Cannot place block inside text"
        );
        expect(value.markup).toBe(markup);
      }
    });

    it("should wrap an inline block from running text in a paragraph when moved next to a block-level block", () => {
      const value = rteValue(`${rteBlock(KEY_A)}<p>Hello ${rteInline(KEY_B)} world</p>`);
      moveRichTextBlock(value, layoutFor(KEY_A, KEY_B), KEY_B, { position: "before", relativeToContentKey: KEY_A }, PROPERTY);
      expect(value.markup).toBe(`<p>${rteInline(KEY_B)}</p>${rteBlock(KEY_A)}<p>Hello  world</p>`);
    });

    it("should drop the wrapping paragraph when an inline block moves into running text", () => {
      const value = rteValue(`<p>${rteInline(KEY_A)}</p><p>Hello ${rteInline(KEY_B)} world</p>`);
      moveRichTextBlock(value, layoutFor(KEY_A, KEY_B), KEY_A, { position: "after", relativeToContentKey: KEY_B }, PROPERTY);
      expect(value.markup).toBe(`<p>Hello ${rteInline(KEY_B)}${rteInline(KEY_A)} world</p>`);
    });

    it("should move an inline block next to another inline block in running text", () => {
      const value = rteValue(`<p>One ${rteInline(KEY_A)} two ${rteInline(KEY_B)} three</p>`);
      moveRichTextBlock(value, layoutFor(KEY_A, KEY_B), KEY_A, { position: "after", relativeToContentKey: KEY_B }, PROPERTY);
      expect(value.markup).toBe(`<p>One  two ${rteInline(KEY_B)}${rteInline(KEY_A)} three</p>`);
    });

    it("should move an inline block with its wrapping paragraph", () => {
      const value = rteValue(`<p>${rteInline(KEY_A)}</p><p>Text</p>${rteBlock(KEY_B)}`);
      const layout = layoutFor(KEY_A, KEY_B);
      moveRichTextBlock(value, layout, KEY_A, { position: "after", relativeToContentKey: KEY_B }, PROPERTY);
      expect(value.markup).toBe(`<p>Text</p>${rteBlock(KEY_B)}<p>${rteInline(KEY_A)}</p>`);
    });

    it("should wrap a bare inline block moved to the end", () => {
      const value = rteValue(`<p>Hello ${rteInline(KEY_A)} world</p>`);
      moveRichTextBlock(value, layoutFor(KEY_A), KEY_A, { position: "last" }, PROPERTY);
      expect(value.markup).toBe(`<p>Hello  world</p><p>${rteInline(KEY_A)}</p>`);
    });

    it("should treat first/last as the markup edges and be idempotent", () => {
      const markup = `${rteBlock(KEY_A)}<p>Text</p>\n${rteBlock(KEY_B)}\n`;
      const value = rteValue(markup);
      const layout = layoutFor(KEY_A, KEY_B);
      expect(moveRichTextBlock(value, layout, KEY_A, { position: "first" }, PROPERTY).moved).toBe(false);
      expect(moveRichTextBlock(value, layout, KEY_B, { position: "last" }, PROPERTY).moved).toBe(false);
      expect(moveRichTextBlock(value, layout, KEY_B, { position: "after", relativeToContentKey: KEY_A }, PROPERTY).moved).toBe(false);
      expect(value.markup).toBe(markup);
    });

    it("should move a block to the very start, past leading text", () => {
      const value = rteValue(`<p>Intro</p>${rteBlock(KEY_A)}`);
      const result = moveRichTextBlock(value, layoutFor(KEY_A), KEY_A, { position: "first" }, PROPERTY);
      expect(result.moved).toBe(true);
      expect(value.markup).toBe(`${rteBlock(KEY_A)}<p>Intro</p>`);
    });

    it("should throw for unknown blocks and markup missing a layout block", () => {
      expectValidationError(
        () => moveRichTextBlock(rteValue(rteBlock(KEY_A)), layoutFor(KEY_A), MISSING_KEY, { position: "first" }, PROPERTY),
        "Block not found"
      );
      expectValidationError(
        () => moveRichTextBlock(rteValue(rteBlock(KEY_A)), layoutFor(KEY_A), KEY_A, { position: "after", relativeToContentKey: MISSING_KEY }, PROPERTY),
        "Relative block not found"
      );
      expectValidationError(
        () => moveRichTextBlock(rteValue(rteBlock(KEY_A)), layoutFor(KEY_A, KEY_B), KEY_B, { position: "first" }, PROPERTY),
        "Block markup not found"
      );
    });
  });

  describe("moveBlock", () => {
    it("should dispatch RichText to the markup move", () => {
      const propertyValue = { markup: `${rteBlock(KEY_A)}${rteBlock(KEY_B)}` };
      const layoutItems = [{ contentKey: KEY_A }, { contentKey: KEY_B }];
      const result = moveBlock(
        { kind: "RichText", propertyValue, container: { layoutItems } as BlockPropertyContext["container"] },
        KEY_A,
        { position: "last" },
        PROPERTY
      );
      expect(result.blockOrder).toEqual([KEY_B, KEY_A]);
      expect(propertyValue.markup).toBe(`${rteBlock(KEY_B)}${rteBlock(KEY_A)}`);
    });

    it("should refuse a key that matches blocks in two areas, leaving the layout untouched", () => {
      // Root: [A (area: [C]), B (area: [C])]
      const layoutItems: BlockLayoutItem[] = [
        { contentKey: KEY_A, areas: [{ key: AREA_KEY, items: [{ contentKey: KEY_C }] }] },
        { contentKey: KEY_B, areas: [{ key: AREA_KEY, items: [{ contentKey: KEY_C }, { contentKey: KEY_D }] }] }
      ];
      const propertyValue = {
        layout: { "Umbraco.BlockGrid": layoutItems },
        contentData: [KEY_A, KEY_B, KEY_C, KEY_D, KEY_C].map(key => ({ key, contentTypeKey: "t", values: [] })),
        settingsData: [],
        expose: []
      };
      const before = JSON.stringify(propertyValue);
      const context = { kind: "BlockGrid" as const, propertyValue, container: { layoutItems } as BlockPropertyContext["container"] };

      expectValidationError(() => moveBlock(context, KEY_C, { position: "last" }, PROPERTY), "Ambiguous block key");
      expectValidationError(
        () => moveBlock(context, KEY_D, { position: "before", relativeToContentKey: KEY_C }, PROPERTY),
        "Ambiguous block key"
      );
      expectValidationError(
        () => moveBlock(context, KEY_D, { position: "last", parentContentKey: KEY_C, areaKey: AREA_KEY }, PROPERTY),
        "Ambiguous block key"
      );
      expect(JSON.stringify(propertyValue)).toBe(before);
    });

    it("should treat a null destination as the root for BlockList and RichText", () => {
      const layoutItems: BlockLayoutItem[] = [{ contentKey: KEY_A }, { contentKey: KEY_B }];
      const result = moveBlock(
        { kind: "BlockList", propertyValue: {}, container: { layoutItems } as BlockPropertyContext["container"] },
        KEY_A,
        { position: "last", parentContentKey: null, areaKey: null },
        PROPERTY
      );
      expect(result.blockOrder).toEqual([KEY_B, KEY_A]);
    });

    it("should refuse an area destination for BlockList and RichText", () => {
      expectValidationError(
        () => moveBlock(
          { kind: "BlockList", propertyValue: {}, container: { layoutItems: [{ contentKey: KEY_A }] } as BlockPropertyContext["container"] },
          KEY_A,
          { position: "last", parentContentKey: KEY_B, areaKey: AREA_KEY },
          PROPERTY
        ),
        "Areas not supported"
      );
    });
  });
});
