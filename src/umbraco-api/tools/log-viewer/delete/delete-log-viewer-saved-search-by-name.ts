import { deleteLogViewerSavedSearchByNameParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteLogViewerSavedSearchByNameTool = {
  name: "delete-log-viewer-saved-search-by-name",
  description: "Deletes a saved search by name",
  inputSchema: deleteLogViewerSavedSearchByNameParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['diagnostics'],
  handler: (async ({ name }: { name: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteLogViewerSavedSearchByName(name, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteLogViewerSavedSearchByNameParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteLogViewerSavedSearchByNameTool);
