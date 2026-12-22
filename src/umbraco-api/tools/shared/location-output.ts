import { z } from "zod";
import { UmbracoManagementClient } from "@umb-management-client";
import {
  createToolResult,
  toProblemDetails,
  UmbracoApiError,
  type HttpResponse,
} from "@umbraco-cms/mcp-server-sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ProblemDetails } from "@/umbraco-api/schemas/index.js";

/**
 * Output schemas for mutation tools whose Umbraco endpoint returns no body but
 * identifies the affected item in the `Location` header.
 *
 * The fields are optional on purpose: if the header is missing, the mutation
 * still happened. Leaving the field out keeps that a success, whereas an empty
 * string or a required field would fail output validation and report a completed
 * mutation as an error, inviting a duplicate on retry.
 */
export const createdIdOutputShape = z.object({ id: z.guid().optional() }).shape;
export type CreatedIdOutputShape = typeof createdIdOutputShape;

export const renamedPathOutputShape = z.object({ path: z.string().optional() }).shape;
export type RenamedPathOutputShape = typeof renamedPathOutputShape;

type ManagementClient = ReturnType<typeof UmbracoManagementClient.getClient>;
type ApiCall = (client: ManagementClient) => Promise<unknown>;

/**
 * Runs a create call (made with CAPTURE_RAW_HTTP_RESPONSE) and returns `{ id }`
 * from the Location header, falling back to the id the caller asked for.
 */
export async function executeCreateApiCallWithId(
  apiCall: ApiCall,
  requestedId?: string | null
): Promise<CallToolResult> {
  return executeWithLocation(apiCall, (location) => {
    // Location header format: {host}/umbraco/management/api/v1/{resource}/{id}
    const id = location?.match(/\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)?.[1] ?? requestedId;
    return id ? { id } : {};
  });
}

/**
 * Runs a file rename call (made with CAPTURE_RAW_HTTP_RESPONSE) and returns the
 * item's new `{ path }` from the Location header.
 */
export async function executeRenameApiCallWithPath(apiCall: ApiCall): Promise<CallToolResult> {
  return executeWithLocation(apiCall, (location) => {
    // Location header format: {host}/umbraco/management/api/v1/{resource}/{encodedPath}
    // The path's own slashes are encoded, so it is always the last segment.
    const encodedPath = location?.match(/\/([^/]+)$/)?.[1];
    if (!encodedPath) return {};
    try {
      return { path: decodeURIComponent(encodedPath) };
    } catch {
      // A malformed percent-encoding in the header is still a successful rename;
      // omit the field rather than reporting a completed mutation as an error.
      return {};
    }
  });
}

async function executeWithLocation(
  apiCall: ApiCall,
  toOutput: (location: string | undefined) => Record<string, unknown>
): Promise<CallToolResult> {
  const response = (await apiCall(
    UmbracoManagementClient.getClient()
  )) as HttpResponse<ProblemDetails | void>;

  if (response.status >= 200 && response.status < 300) {
    return createToolResult(toOutput(response.headers?.["location"] ?? response.headers?.["Location"]));
  }

  // Throw rather than build the error result directly, so this goes through the
  // same withErrorHandling path (and its logToolError call) as every other tool.
  throw new UmbracoApiError(toProblemDetails(response));
}
