import { withFreshNestedBlockKeys } from "../block-key-regeneration.js";

const CONTENT = "aaaaaaaa-0000-0000-0000-000000000001";
const SETTINGS = "aaaaaaaa-0000-0000-0000-000000000002";
const CHILD = "aaaaaaaa-0000-0000-0000-000000000003";
const DEEP = "aaaaaaaa-0000-0000-0000-000000000004";
const LAYOUT_KEY = "bbbbbbbb-0000-0000-0000-000000000001";
const AREA_KEY = "cccccccc-0000-0000-0000-000000000001";
const ELEMENT_ID = "dddddddd-0000-0000-0000-000000000001";
const RTE_BLOCK = "eeeeeeee-0000-0000-0000-000000000001";

type Entry = { key: string; contentTypeKey: string; values: Array<{ alias: string; value: unknown }> };
type LayoutItem = { key?: string; contentKey: string; settingsKey?: string | null; isExternalContent?: boolean; areas?: Array<{ key: string; items: LayoutItem[] }> };
type Container = {
  layout: Record<string, LayoutItem[]>;
  contentData: Entry[];
  settingsData: Entry[];
  expose: Array<{ contentKey: string; culture: string | null }>;
};
type RteValue = { markup: string; blocks: Container };

const deepList = (): Container => ({
  layout: { "Umbraco.BlockList": [{ contentKey: DEEP }] },
  contentData: [{ key: DEEP, contentTypeKey: "deep", values: [{ alias: "title", value: "deep" }] }],
  settingsData: [],
  expose: [{ contentKey: DEEP, culture: null }]
});

// A BlockGrid value: a container block (with settings) holding a child in a named area, a Library
// Element reference, and a nested BlockList inside the child's values.
const gridValue = (): Container => ({
  layout: {
    "Umbraco.BlockGrid": [
      {
        key: LAYOUT_KEY,
        contentKey: CONTENT,
        settingsKey: SETTINGS,
        areas: [{ key: AREA_KEY, items: [{ contentKey: CHILD }, { contentKey: ELEMENT_ID, isExternalContent: true }] }]
      }
    ]
  },
  contentData: [
    { key: CONTENT, contentTypeKey: "container", values: [] },
    { key: CHILD, contentTypeKey: "child", values: [{ alias: "inner", value: deepList() }] }
  ],
  settingsData: [{ key: SETTINGS, contentTypeKey: "settings", values: [] }],
  expose: [{ contentKey: CONTENT, culture: null }, { contentKey: CHILD, culture: "en-US" }]
});

describe("withFreshNestedBlockKeys", () => {
  it("should return a value without blocks unchanged", () => {
    expect(withFreshNestedBlockKeys("text")).toEqual({ value: "text", renewedCount: 0 });
    expect(withFreshNestedBlockKeys(null)).toEqual({ value: null, renewedCount: 0 });
    const plain = { foo: "bar" };
    expect(withFreshNestedBlockKeys(plain).value).toBe(plain);
  });

  it("should renew every block key and rewrite layout, areas and expose to match", () => {
    const input = gridValue();
    const { value, renewedCount } = withFreshNestedBlockKeys(input);
    const out = value as Container;

    // CONTENT, CHILD, SETTINGS at this level, DEEP one level down
    expect(renewedCount).toBe(4);

    const [newContent, newChild] = out.contentData.map(e => e.key);
    const newSettings = out.settingsData[0].key;
    expect([newContent, newChild, newSettings]).not.toContain(CONTENT);
    expect(new Set([newContent, newChild, newSettings, CONTENT, CHILD, SETTINGS]).size).toBe(6);

    const root = out.layout["Umbraco.BlockGrid"][0];
    expect(root.contentKey).toBe(newContent);
    expect(root.settingsKey).toBe(newSettings);
    expect(root.key).not.toBe(LAYOUT_KEY);
    expect(root.areas![0].key).toBe(AREA_KEY);
    expect(root.areas![0].items[0].contentKey).toBe(newChild);
    expect(out.expose).toEqual([{ contentKey: newContent, culture: null }, { contentKey: newChild, culture: "en-US" }]);
  });

  it("should keep a Library Element reference's contentKey", () => {
    const out = withFreshNestedBlockKeys(gridValue()).value as Container;
    const reference = out.layout["Umbraco.BlockGrid"][0].areas![0].items[1];
    expect(reference).toEqual({ contentKey: ELEMENT_ID, isExternalContent: true });
  });

  it("should renew blocks at any depth, consistently within each container", () => {
    const out = withFreshNestedBlockKeys(gridValue()).value as Container;
    const inner = out.contentData[1].values[0].value as Container;
    const newDeep = inner.contentData[0].key;
    expect(newDeep).not.toBe(DEEP);
    expect(inner.layout["Umbraco.BlockList"][0].contentKey).toBe(newDeep);
    expect(inner.expose[0].contentKey).toBe(newDeep);
    expect(inner.contentData[0].values[0].value).toBe("deep");
  });

  it("should rewrite RichText markup to the renewed keys and leave other markup alone", () => {
    const rte: RteValue = {
      markup: `<p>Hi</p><umb-rte-block data-content-key="${RTE_BLOCK}"><!--Umbraco-Block--></umb-rte-block><p><umb-rte-block-inline data-content-key='${ELEMENT_ID}'></umb-rte-block-inline></p>`,
      blocks: {
        layout: { "Umbraco.RichText": [{ contentKey: RTE_BLOCK }, { contentKey: ELEMENT_ID, isExternalContent: true }] },
        contentData: [{ key: RTE_BLOCK, contentTypeKey: "t", values: [] }],
        settingsData: [],
        expose: [{ contentKey: RTE_BLOCK, culture: null }]
      }
    };
    const out = withFreshNestedBlockKeys(rte).value as RteValue;
    const newKey = out.blocks.contentData[0].key;
    expect(newKey).not.toBe(RTE_BLOCK);
    expect(out.markup).toBe(
      `<p>Hi</p><umb-rte-block data-content-key="${newKey}"><!--Umbraco-Block--></umb-rte-block><p><umb-rte-block-inline data-content-key='${ELEMENT_ID}'></umb-rte-block-inline></p>`
    );
    expect(out.blocks.layout["Umbraco.RichText"].map(l => l.contentKey)).toEqual([newKey, ELEMENT_ID]);
  });

  it("should not mutate the input", () => {
    const input = gridValue();
    const snapshot = JSON.stringify(input);
    withFreshNestedBlockKeys(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("should give two copies of the same value different keys", () => {
    const first = withFreshNestedBlockKeys(gridValue()).value as Container;
    const second = withFreshNestedBlockKeys(gridValue()).value as Container;
    expect(first.contentData[0].key).not.toBe(second.contentData[0].key);
  });
});
