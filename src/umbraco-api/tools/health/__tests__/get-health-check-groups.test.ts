import GetHealthCheckGroupsTool from "../get/get-health-check-groups.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";


describe("get-health-check-groups", () => {
  setupTestEnvironment();

  it("should get health check groups", async () => {
    const result = await GetHealthCheckGroupsTool.handler({
    }, createMockRequestHandlerExtra());

    validateToolResponse(GetHealthCheckGroupsTool, result);
    expect(createSnapshotResult(result)).toMatchSnapshot();
  });

  it("should handle invalid parameters", async () => {
    const result = await GetHealthCheckGroupsTool.handler({
    }, createMockRequestHandlerExtra());

    expect(result).toMatchSnapshot();
  });
});
