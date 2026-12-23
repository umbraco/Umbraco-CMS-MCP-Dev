import {
  putDocumentTypeFolderByIdParams,
  putDocumentTypeFolderByIdBody,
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

const updateDocumentTypeFolderSchema = {
  id: putDocumentTypeFolderByIdParams.shape.id,
  data: z.object(putDocumentTypeFolderByIdBody.shape),
};

const UpdateDocumentTypeFolderTool = {
  name: "update-document-type-folder",
  description: "Updates a document type folder by Id",
  inputSchema: updateDocumentTypeFolderSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update', 'folders'],
  handler: (async (model: { id: string; data: { name: string } }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentTypeFolderById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateDocumentTypeFolderSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateDocumentTypeFolderTool);
