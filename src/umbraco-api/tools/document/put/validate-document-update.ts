import { ValidateUpdateDocumentRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putDocumentByIdValidateParams,
  putDocumentByIdValidateBody,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoDocumentPermissions } from "../constants.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  executeVoidApiCall,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

const validateDocumentUpdateSchema = {
  id: putDocumentByIdValidateParams.shape.id,
  data: z.object(putDocumentByIdValidateBody.shape),
};

const ValidateDocumentUpdateTool = {
  name: "validate-document-update",
  description: "Validates changes to an existing document, using the Umbraco API (PUT, does not persist changes). Use this instead of validate-document when validating an update to a document that already exists - it only requires Update permission on the document, not Create permission on its parent.",
  inputSchema: validateDocumentUpdateSchema,
  annotations: {
    readOnlyHint: true,
  },
  slices: ['validate'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoDocumentPermissions.Update),
  handler: (async (model: { id: string; data: ValidateUpdateDocumentRequestModel }) => {
    return executeVoidApiCall((client) =>
      client.putDocumentByIdValidate(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof validateDocumentUpdateSchema>;

export default withStandardDecorators(ValidateDocumentUpdateTool);
