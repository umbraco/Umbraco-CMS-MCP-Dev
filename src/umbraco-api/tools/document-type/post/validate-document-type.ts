import { postDocumentTypeBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { CreateDocumentTypeRequestModel } from "@/umbraco-api/schemas/index.js";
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

const ValidateDocumentTypePostTool = {
  name: "validate-document-type-post",
  description: "Validates a document type using the Umbraco API (POST, does not persist changes).",
  inputSchema: postDocumentTypeBody.shape,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: CreateDocumentTypeRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postDocumentType(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postDocumentTypeBody.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateDocumentTypePostTool);
