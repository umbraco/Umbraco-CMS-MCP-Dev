import { MemberTypeTestHelper } from "./helpers/member-type-helper.js";
import GetMemberTypeRootTool from "../items/get/get-root.js";
import { MemberTypeBuilder } from "./helpers/member-type-builder.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("member-type-tree", () => {
  setupTestEnvironment();

  const TEST_ROOT_NAME = "_Test Root MemberType";

  afterEach(async () => {
    await MemberTypeTestHelper.cleanup(TEST_ROOT_NAME);
  });

  describe("root", () => {
    it("should get root items", async () => {
      // Create a root member type
      await new MemberTypeBuilder()
        .withName(TEST_ROOT_NAME)
        .withIcon("icon-user")
        .create();

      const result = await GetMemberTypeRootTool.handler(
        {
          foldersOnly: undefined,
        },
        createMockRequestHandlerExtra()
      );

      // Normalize and verify response
      const normalizedItems = createSnapshotResult(result);
      expect(normalizedItems).toMatchSnapshot();
    });
  });
}); 