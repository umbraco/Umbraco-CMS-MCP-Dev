import { UpdateDocumentBlueprintRequestModel } from "@/umbraco-api/schemas/updateDocumentBlueprintRequestModel.js";
import {
  putDocumentBlueprintByIdParams,
  putDocumentBlueprintByIdBody,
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
} from "../../shared/void-output.js";

const updateDocumentBlueprintSchema = z.object({
  id: putDocumentBlueprintByIdParams.shape.id,
  data: z.object(putDocumentBlueprintByIdBody.shape),
});

type UpdateDocumentBlueprintParams = z.infer<typeof updateDocumentBlueprintSchema>;

const UpdateDocumentBlueprintTool = {
  name: "update-document-blueprint",
  description: "Updates a document blueprint by Id",
  inputSchema: updateDocumentBlueprintSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: UpdateDocumentBlueprintParams) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentBlueprintById(model.id, model.data as UpdateDocumentBlueprintRequestModel, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateDocumentBlueprintSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateDocumentBlueprintTool);
