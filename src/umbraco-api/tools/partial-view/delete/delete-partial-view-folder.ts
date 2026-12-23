import { deletePartialViewFolderByPathParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeletePartialViewFolderTool = {
  name: "delete-partial-view-folder",
  description: "Deletes a partial view folder by its path",
  inputSchema: deletePartialViewFolderByPathParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'folders'],
  handler: (async ({ path }: { path: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deletePartialViewFolderByPath(path, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deletePartialViewFolderByPathParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeletePartialViewFolderTool);