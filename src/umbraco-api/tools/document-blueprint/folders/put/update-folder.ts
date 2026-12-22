import { UpdateFolderResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  putDocumentBlueprintFolderByIdParams,
  putDocumentBlueprintFolderByIdBody,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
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

const updateDocumentBlueprintFolderSchema = z.object({
  id: putDocumentBlueprintFolderByIdParams.shape.id,
  data: z.object(putDocumentBlueprintFolderByIdBody.shape),
});

type UpdateDocumentBlueprintFolderParams = z.infer<typeof updateDocumentBlueprintFolderSchema>;

const UpdateDocumentBlueprintFolderTool = {
  name: "update-document-blueprint-folder",
  description: "Updates a document blueprint folder",
  inputSchema: updateDocumentBlueprintFolderSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update', 'folders'],
  handler: (async ({ id, data }: UpdateDocumentBlueprintFolderParams) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentBlueprintFolderById(id, data as UpdateFolderResponseModel, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateDocumentBlueprintFolderSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateDocumentBlueprintFolderTool);
