import { deleteDocumentTypeFolderByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteDocumentTypeFolderTool = {
  name: "delete-document-type-folder",
  description: "Deletes a document type folder by Id",
  inputSchema: deleteDocumentTypeFolderByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'folders'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteDocumentTypeFolderById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteDocumentTypeFolderByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteDocumentTypeFolderTool);
