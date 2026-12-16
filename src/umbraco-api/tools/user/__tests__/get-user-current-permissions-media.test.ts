import GetUserCurrentPermissionsMediaTool from "../get/get-user-current-permissions-media.js";
import { getUserCurrentPermissionsMediaQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  normalizeErrorResponse,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("get-user-current-permissions-media", () => {
  setupTestEnvironment();

  it("should get current user media permissions", async () => {
    // Act
    const params = { id: undefined, ...getUserCurrentPermissionsMediaQueryParams.parse({}) };
    const result = await GetUserCurrentPermissionsMediaTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();
  });

  it("should handle non-existent media ID", async () => {
    // Act
    const params = { id: undefined, ...getUserCurrentPermissionsMediaQueryParams.parse({
      id: [BLANK_UUID]
    }) };
    const result = await GetUserCurrentPermissionsMediaTool.handler(params, createMockRequestHandlerExtra());

    // Assert - This may return empty results or error depending on API behavior
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();
  });
});
