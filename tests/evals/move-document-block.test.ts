import { describe, it } from "@jest/globals";
import { setupConsoleMock, runScenarioTest } from "@umbraco-cms/mcp-server-sdk/evals";
import "./helpers/e2e-setup.js";

const MOVE_BLOCK_TOOLS = [
  "get-document-root",
  "get-document-children",
  "get-document-by-id",
  "move-document-block"
] as const;

const MOVE_GRID_BLOCK_TOOLS = [
  "find-data-type",
  "create-data-type",
  "delete-data-type",
  "create-element-type",
  "create-document-type",
  "delete-document-type",
  "create-document",
  "get-document-by-id",
  "delete-document",
  "create-document-block",
  "move-document-block"
] as const;

// Fixed so the prompt can spell out the BlockGrid area configuration.
const GRID_AREA_KEY = "5d2e7a41-8b3c-4f6d-9e1a-2c3b4d5e6f70";

describe("move-document-block eval tests", () => {
  setupConsoleMock();

  it("should reorder a block and restore its position",
    runScenarioTest({
      prompt: `Complete these tasks in order:
- Get the root document of Umbraco
- Find the 'Blogs' document under the root node
- Find an existing blog post document under 'Blogs'
- Look at the 'mainContent' property which contains a BlockList, and note the order of the blocks (their contentKeys in the layout)
- Move the first block to the last position using move-document-block
- Check the blockOrder returned by the tool to confirm the move
- Move the same block back to the first position so the original order is restored
- When done, say 'The move document block workflow has completed successfully'`,
      tools: MOVE_BLOCK_TOOLS,
      requiredTools: ["move-document-block", "get-document-by-id"],
      successPattern: "move document block workflow has completed successfully",
      options: { maxTurns: 15 }
    }),
    180000
  );

  it("should move a BlockGrid block into another block's area and back to the root",
    runScenarioTest({
      prompt: `Complete these tasks in order. IMPORTANT: If any step fails because an item already exists, delete the existing item first and retry. Keep track of every ID returned so you can use it in later steps and delete it during cleanup.

1. Use find-data-type to find the built-in 'Textstring' data type and note its ID.
2. Create two ELEMENT TYPES with create-element-type, each with one property (tab 'Content', dataTypeId = the Textstring ID):
   - '_TestGridItem', alias 'testGridItem', icon 'icon-document', property name 'Title' alias 'title'
   - '_TestGridContainer', alias 'testGridContainer', icon 'icon-box', property name 'Heading' alias 'heading'
3. Create a BlockGrid data type with create-data-type: name '_TestMoveGrid', editorAlias 'Umbraco.BlockGrid', editorUiAlias 'Umb.PropertyEditorUi.BlockGrid', and these values:
   - alias 'gridColumns', value 12
   - alias 'blocks', value: an array of two block configurations:
     { "contentElementTypeKey": "<item element type ID>", "label": "Item", "allowAtRoot": true, "allowInAreas": true, "columnSpanOptions": [], "rowMinSpan": 1, "rowMaxSpan": 1 }
     { "contentElementTypeKey": "<container element type ID>", "label": "Container", "allowAtRoot": true, "allowInAreas": false, "columnSpanOptions": [], "rowMinSpan": 1, "rowMaxSpan": 1, "areaGridColumns": 12, "areas": [{ "key": "${GRID_AREA_KEY}", "alias": "main", "columnSpan": 12, "rowSpan": 1, "minAllowed": 0, "maxAllowed": null, "specifiedAllowance": [] }] }
4. Create a DOCUMENT TYPE with create-document-type: name '_TestMoveGridPage', alias 'testMoveGridPage', icon 'icon-document', allowedAsRoot true, one property name 'Grid' alias 'grid' using the BlockGrid data type from step 3, tab 'Content'.
5. Create a document '_TestMoveGridDoc' of that document type with create-document (leave the grid empty).
6. With create-document-block on the 'grid' property, add at the root: first a container block (the container element type, heading 'Box'), then an item block (the item element type, title 'Loose item'). Note both contentKeys.
7. Use move-document-block to move the item block INTO the container block's area: target { position: "first", parentContentKey: <container contentKey>, areaKey: "${GRID_AREA_KEY}" }. Check the result: parentContentKey must be the container's contentKey and blockOrder must contain the item's contentKey.
8. Read the document back with get-document-by-id and confirm the item now sits in the container's area and no longer at the root.
9. Use move-document-block to move the item block back to the property ROOT, after the container: target { position: "after", relativeToContentKey: <container contentKey>, parentContentKey: null, areaKey: null }. Check the result's parentContentKey and areaKey are null.
10. Clean up: delete the document, then the document type, then both element types with delete-document-type, then the data type with delete-data-type.
11. When done, say 'The move grid block workflow has completed successfully'`,
      tools: MOVE_GRID_BLOCK_TOOLS,
      requiredTools: ["create-data-type", "create-document-block", "move-document-block"],
      successPattern: "move grid block workflow has completed successfully",
      options: { maxTurns: 35 }
    }),
    360000
  );
});
