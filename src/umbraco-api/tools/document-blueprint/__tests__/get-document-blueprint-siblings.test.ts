import { DocumentBlueprintTestHelper } from "./helpers/document-blueprint-test-helper.js";
import GetDocumentBlueprintSiblingsTool from "../get/get-siblings.js";
import { DocumentBlueprintFolderBuilder } from "./helpers/document-blueprint-folder-builder.js";
import { DocumentBlueprintBuilder } from "./helpers/document-blueprint-builder.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("get-document-blueprint-siblings", () => {
  const TEST_FOLDER_NAME = "_Test Siblings Folder";
  const TEST_BLUEPRINT_1 = "_Test Sibling Blueprint 1";
  const TEST_BLUEPRINT_2 = "_Test Sibling Blueprint 2";
  const TEST_BLUEPRINT_3 = "_Test Sibling Blueprint 3";
  setupTestEnvironment();

  afterEach(async () => {
    // Clean up test items - must delete children before parent
    await DocumentBlueprintTestHelper.cleanup(TEST_BLUEPRINT_1);
    await DocumentBlueprintTestHelper.cleanup(TEST_BLUEPRINT_2);
    await DocumentBlueprintTestHelper.cleanup(TEST_BLUEPRINT_3);
    await DocumentBlueprintTestHelper.cleanup(TEST_FOLDER_NAME);

    // Restore console.error after cleanup
  }, 15000);

  it("should get sibling blueprints", async () => {
    // Arrange: Create a parent folder
    const folderBuilder = await new DocumentBlueprintFolderBuilder(
      TEST_FOLDER_NAME
    ).create();

    // Create multiple child blueprints at the same level
    const blueprint1 = await new DocumentBlueprintBuilder(TEST_BLUEPRINT_1)
      .withParentId(folderBuilder.getId())
      .create();

    await new DocumentBlueprintBuilder(TEST_BLUEPRINT_2)
      .withParentId(folderBuilder.getId())
      .create();

    await new DocumentBlueprintBuilder(TEST_BLUEPRINT_3)
      .withParentId(folderBuilder.getId())
      .create();

    // Act: Get siblings of blueprint1
    const result = await GetDocumentBlueprintSiblingsTool.handler(
      {
        before: undefined,
        after: undefined,
        foldersOnly: undefined,
        target: blueprint1.getId(),
      },
      createMockRequestHandlerExtra()
    );

    // Assert: Normalize and verify response
    const normalizedItems = createSnapshotResult(result);
    expect(normalizedItems).toMatchSnapshot();
  }, 15000);

  it("should handle non-existent target", async () => {
    // Act: Try to get siblings of non-existent item
    const result = await GetDocumentBlueprintSiblingsTool.handler(
      {
        before: undefined,
        after: undefined,
        foldersOnly: undefined,
        target: BLANK_UUID,
      },
      createMockRequestHandlerExtra()
    );

    // Assert: Verify error response
    expect(result).toMatchSnapshot();
  });
});
