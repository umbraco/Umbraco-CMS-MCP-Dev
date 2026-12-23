import { getPropertyTypeIsUsedQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import GetPropertyTypeIsUsedTool from "../get/get-property-type-is-used.js";
import { PropertyTypeTestHelper } from "./helpers/property-type-test-helper.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  normalizeErrorResponse,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";

describe("get-property-type-is-used", () => {
  setupTestEnvironment();

  let headerControlsId: string | null;
  const titlePropertyAlias = "title";

  beforeEach(async () => {
    // Get the headerControls document type ID and title property alias
    headerControlsId = await PropertyTypeTestHelper.getHeaderControlsId();
  });

  it.skip("should check if a property type is used with both parameters", async () => {
    const params = { contentTypeId: undefined, propertyAlias: undefined, ...getPropertyTypeIsUsedQueryParams.parse({
      contentTypeId: headerControlsId!,
      propertyAlias: titlePropertyAlias,
    }) };
    const result = await GetPropertyTypeIsUsedTool.handler(params, createMockRequestHandlerExtra());

    // Validate response against tool's output schema
    const data = validateToolResponse(GetPropertyTypeIsUsedTool, result);
    expect(data).toHaveProperty("isUsed");

    expect(createSnapshotResult(result)).toMatchSnapshot();
  });

  it("should handle empty parameters", async () => {
    const params = { contentTypeId: undefined, propertyAlias: undefined, ...getPropertyTypeIsUsedQueryParams.parse({}) };
    const result = await GetPropertyTypeIsUsedTool.handler(params, createMockRequestHandlerExtra());
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });
});
