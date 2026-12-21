import { z } from "zod";
import { UmbracoManagementClient } from "@umb-management-client";
import { executeVoidApiCall } from "@umbraco-cms/mcp-server-sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/**
 * Output schema for mutation tools whose Umbraco endpoint returns no body.
 *
 * Declaring it makes the `@umbraco-cms/mcp-dev/tool-types` registry expose
 * `output: {}` instead of `output: unknown`, so consumers need no type
 * assertion at the call site.
 */
export const emptyOutputSchema = z.object({});
export const emptyOutputShape = emptyOutputSchema.shape;
export type EmptyOutputShape = typeof emptyOutputShape;

type ManagementClient = ReturnType<typeof UmbracoManagementClient.getClient>;

/**
 * Same as the SDK's `executeVoidApiCall`, but sets `structuredContent: {}` on
 * success. The MCP SDK rejects a successful result from a tool that declares
 * an `outputSchema` but returns no `structuredContent`, so tools using
 * `emptyOutputShape` must call this instead.
 */
export async function executeVoidApiCallWithEmptyOutput(
  apiCall: (client: ManagementClient) => Promise<unknown>
): Promise<CallToolResult> {
  const result = await executeVoidApiCall<ManagementClient>(apiCall);
  return result.isError ? result : { ...result, structuredContent: {} };
}
