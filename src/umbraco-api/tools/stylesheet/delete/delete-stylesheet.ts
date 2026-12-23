import { deleteStylesheetByPathParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteStylesheetTool = {
  name: "delete-stylesheet",
  description: "Deletes a stylesheet by its path",
  inputSchema: deleteStylesheetByPathParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete'],
  handler: (async (model: { path: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteStylesheetByPath(model.path, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteStylesheetByPathParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteStylesheetTool);
