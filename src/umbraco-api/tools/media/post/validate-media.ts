import { CreateMediaRequestModel } from "@/umbraco-api/schemas/index.js";
import { postMediaValidateBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const ValidateMediaTool = {
  name: "validate-media",
  description: "Validates a media item using the Umbraco API.",
  inputSchema: postMediaValidateBody.shape,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: CreateMediaRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postMediaValidate(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postMediaValidateBody.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateMediaTool);
