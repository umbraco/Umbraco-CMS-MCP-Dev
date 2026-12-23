import { deleteStylesheetFolderByPathParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteStylesheetFolderTool = {
  name: "delete-stylesheet-folder",
  description: "Deletes a stylesheet folder by its path",
  inputSchema: deleteStylesheetFolderByPathParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'folders'],
  handler: (async (model: { path: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteStylesheetFolderByPath(model.path, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteStylesheetFolderByPathParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteStylesheetFolderTool);
