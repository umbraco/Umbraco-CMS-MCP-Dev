import { deleteRecycleBinMediaByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteMediaRecycleBinItemTool = {
  name: "delete-media-recycle-bin-item",
  description: "Permanently deletes a media item from the recycle bin by its id",
  inputSchema: deleteRecycleBinMediaByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'recycle-bin'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteRecycleBinMediaById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteRecycleBinMediaByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteMediaRecycleBinItemTool);
