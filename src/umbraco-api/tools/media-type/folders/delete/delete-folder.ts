import { deleteMediaTypeFolderByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";
import {
  emptyOutputShape,
  executeVoidApiCallWithEmptyOutput,
  type EmptyOutputShape,
} from "../../../shared/void-output.js";

const DeleteMediaTypeFolderTool = {
  name: "delete-media-type-folder",
  description: "Deletes a media type folder by Id",
  inputSchema: deleteMediaTypeFolderByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'folders'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteMediaTypeFolderById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteMediaTypeFolderByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteMediaTypeFolderTool);
