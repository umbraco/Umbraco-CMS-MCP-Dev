import { deletePartialViewByPathParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeletePartialViewTool = {
  name: "delete-partial-view",
  description: "Deletes a partial view by its path",
  inputSchema: deletePartialViewByPathParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete'],
  handler: (async ({ path }: { path: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deletePartialViewByPath(path, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deletePartialViewByPathParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeletePartialViewTool);