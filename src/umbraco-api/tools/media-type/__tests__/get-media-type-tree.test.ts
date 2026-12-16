import { MediaTypeTestHelper } from "./helpers/media-type-helper.js";
import GetMediaTypeAncestorsTool from "../items/get/get-ancestors.js";
import GetMediaTypeChildrenTool from "../items/get/get-children.js";
import { MediaTypeFolderBuilder } from "./helpers/media-type-folder-builder.js";
import { MediaTypeBuilder } from "./helpers/media-type-builder.js";
import { MediaTypeFolderTestHelper } from "./helpers/media-type-folder-helper.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("media-type-tree", () => {
  setupTestEnvironment();

  const TEST_ROOT_NAME = "_Test Root MediaType";
  const TEST_FOLDER_NAME = "_Test Folder MediaType";
  const TEST_CHILD_NAME = "_Test Child MediaType";

  beforeEach(async () => {
    // Clean up any leftover media types from previous runs
    await MediaTypeTestHelper.cleanup(TEST_CHILD_NAME);
    await MediaTypeTestHelper.cleanup(TEST_ROOT_NAME);
    await MediaTypeFolderTestHelper.cleanup(TEST_FOLDER_NAME);
  });

  afterEach(async () => {
    await MediaTypeTestHelper.cleanup(TEST_CHILD_NAME);
    await MediaTypeTestHelper.cleanup(TEST_ROOT_NAME);
    await MediaTypeFolderTestHelper.cleanup(TEST_FOLDER_NAME);
  });

  //can't test root as it will change throughout testing

  describe("children", () => {
    it("should get child items", async () => {
      // Create parent folder
      const folderBuilder = await new MediaTypeFolderBuilder()
        .withName(TEST_FOLDER_NAME)
        .create();

      // Create child media type
      await new MediaTypeBuilder()
        .withName(TEST_CHILD_NAME)
        .withIcon("icon-folder")
        .withParentId(folderBuilder.getId())
        .create();

      const result = await GetMediaTypeChildrenTool.handler(
        {
          foldersOnly: undefined,
          parentId: folderBuilder.getId(),
        },
        createMockRequestHandlerExtra()
      );

      // Normalize and verify response
      const normalizedItems = createSnapshotResult(result);
      expect(normalizedItems).toMatchSnapshot();
    });

    it("should handle non-existent parent", async () => {
      const result = await GetMediaTypeChildrenTool.handler(
        {
          foldersOnly: undefined,
          parentId: BLANK_UUID,
        },
        createMockRequestHandlerExtra()
      );

      expect(result).toMatchSnapshot();
    });
  });

  describe("ancestors", () => {
    it("should get ancestor items", async () => {
      // Create folder structure
      const folderBuilder = await new MediaTypeFolderBuilder()
        .withName(TEST_FOLDER_NAME)
        .create();

      const childBuilder = await new MediaTypeBuilder()
        .withName(TEST_CHILD_NAME)
        .withParentId(folderBuilder.getId())
        .create();

      const result = await GetMediaTypeAncestorsTool.handler(
        {
          descendantId: childBuilder.getId(),
        },
        createMockRequestHandlerExtra()
      );

      // Normalize and verify response
      const normalizedItems = createSnapshotResult(result);
      expect(normalizedItems).toMatchSnapshot();
    });

    it("should handle non-existent item", async () => {
      const result = await GetMediaTypeAncestorsTool.handler(
        {
          descendantId: BLANK_UUID,
        },
        createMockRequestHandlerExtra()
      );

      expect(result).toMatchSnapshot();
    });
  });
});
