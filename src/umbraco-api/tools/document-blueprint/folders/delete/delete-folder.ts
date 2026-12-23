import { deleteDocumentBlueprintFolderByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteDocumentBlueprintFolderTool = {
  name: "delete-document-blueprint-folder",
  description: "Deletes a document blueprint folder by Id",
  inputSchema: deleteDocumentBlueprintFolderByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'folders'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteDocumentBlueprintFolderById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteDocumentBlueprintFolderByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteDocumentBlueprintFolderTool);
