import { deleteTemporaryFileByIdParams } from "@/umbraco-api/temporary-file/types.zod.js";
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

const DeleteTemporaryFileTool = {
  name: "delete-temporary-file",
  description: "Deletes a temporary file by Id",
  inputSchema: deleteTemporaryFileByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteTemporaryFileById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteTemporaryFileByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteTemporaryFileTool);
