import { UpdateDocumentTypeRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putDocumentTypeByIdParams,
  putDocumentTypeByIdBody,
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

const validateDocumentTypeSchema = {
  id: putDocumentTypeByIdParams.shape.id,
  data: z.object(putDocumentTypeByIdBody.shape),
};

const ValidateDocumentTypeTool = {
  name: "validate-document-type",
  description: "Validates a document type using the Umbraco API (PUT, does not persist changes).",
  inputSchema: validateDocumentTypeSchema,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: { id: string; data: UpdateDocumentTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentTypeById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof validateDocumentTypeSchema, EmptyOutputShape>;

export default withStandardDecorators(ValidateDocumentTypeTool);
