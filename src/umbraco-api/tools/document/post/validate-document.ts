import { postDocumentValidateBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const ValidateDocumentTool = {
  name: "validate-document",
  description: "Validates a create document model, using the Umbraco API.",
  inputSchema: postDocumentValidateBody.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    readOnlyHint: true,
  },
  slices: ['validate'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoDocumentPermissions.Create),
  handler: (async (model: z.infer<typeof postDocumentValidateBody>) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postDocumentValidate(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postDocumentValidateBody.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateDocumentTool);
