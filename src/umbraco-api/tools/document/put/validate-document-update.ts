import { ValidateUpdateDocumentRequestModel } from "@/umbraco-api/schemas/index.js";
import { putDocumentByIdValidateBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoDocumentPermissions } from "../constants.js";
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

const validateDocumentUpdateSchema = {
  id: z.guid(),
  data: z.object(putDocumentByIdValidateBody.shape),
};

const ValidateDocumentUpdateTool = {
  name: "validate-document-update",
  description: "Validates changes to an existing document, using the Umbraco API (PUT, does not persist changes). Use this instead of validate-document when validating an update to a document that already exists - it only requires Update permission on the document, not Create permission on its parent.",
  inputSchema: validateDocumentUpdateSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    readOnlyHint: true,
  },
  slices: ['validate'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoDocumentPermissions.Update),
  handler: (async (model: { id: string; data: ValidateUpdateDocumentRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentByIdValidate(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof validateDocumentUpdateSchema, EmptyOutputShape>;

export default withStandardDecorators(ValidateDocumentUpdateTool);
