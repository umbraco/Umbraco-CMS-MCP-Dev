import { postLogViewerSavedSearchBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { SavedLogSearchRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";
import {
  emptyOutputShape,
  executeVoidApiCallWithEmptyOutput,
  type EmptyOutputShape,
} from "../../shared/void-output.js";

const PostLogViewerSavedSearchTool = {
  name: "post-log-viewer-saved-search",
  description: "Create a new log viewer saved search",
  inputSchema: postLogViewerSavedSearchBody.shape,
  outputSchema: emptyOutputShape,
  slices: ['diagnostics'],
  handler: (async (model: SavedLogSearchRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postLogViewerSavedSearch(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postLogViewerSavedSearchBody.shape, EmptyOutputShape>;

export default withStandardDecorators(PostLogViewerSavedSearchTool);
