import { z } from "zod";
import { UmbracoManagementClient } from "@umb-management-client";
import { createToolResult, executeVoidApiCall } from "@umbraco-cms/mcp-server-sdk";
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
 * Same as the SDK's `executeVoidApiCall`, but returns `createToolResult({})` on
 * success. The MCP SDK rejects a successful result from a tool that declares
 * an `outputSchema` but returns no `structuredContent`, so tools using
 * `emptyOutputShape` must call this instead.
 *
 * Going through `createToolResult` keeps these tools' results shaped like
 * every other tool with an output schema: the text content mirrors the
 * structured content (`"{}"`), or is omitted when
 * DISABLE_OUTPUT_COMPATIBILITY_MODE is set. Errors pass through unchanged.
 */
export async function executeVoidApiCallWithEmptyOutput(
  apiCall: (client: ManagementClient) => Promise<unknown>
): Promise<CallToolResult> {
  const result = await executeVoidApiCall<ManagementClient>(apiCall);
  return result.isError ? result : createToolResult({});
}
