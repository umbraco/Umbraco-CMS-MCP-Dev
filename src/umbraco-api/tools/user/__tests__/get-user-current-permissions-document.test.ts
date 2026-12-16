import GetUserCurrentPermissionsDocumentTool from "../get/get-user-current-permissions-document.js";
import { getUserCurrentPermissionsDocumentQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("get-user-current-permissions-document", () => {
  setupTestEnvironment();

  it("should get current user document permissions", async () => {
    // Act
    const params = { id: undefined, ...getUserCurrentPermissionsDocumentQueryParams.parse({}) };
    const result = await GetUserCurrentPermissionsDocumentTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    // The MCP server rejects results that don't match the outputSchema (#548)
    validateToolResponse(GetUserCurrentPermissionsDocumentTool, result);
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();
  });

  it("should handle non-existent document ID", async () => {
    // Act
    const params = { id: undefined, ...getUserCurrentPermissionsDocumentQueryParams.parse({
      id: [BLANK_UUID]
    }) };
    const result = await GetUserCurrentPermissionsDocumentTool.handler(params, createMockRequestHandlerExtra());

    // Assert - This may return empty results or error depending on API behavior
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();
  });
});
