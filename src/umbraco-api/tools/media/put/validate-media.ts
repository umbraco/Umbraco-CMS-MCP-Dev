import { UpdateMediaRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putMediaByIdValidateParams,
  putMediaByIdValidateBody,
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

const inputSchema = {
  id: putMediaByIdValidateParams.shape.id,
  data: z.object(putMediaByIdValidateBody.shape),
};

const ValidateMediaUpdateTool = {
  name: "validate-media-update",
  description: "Validates media data before updating an existing media item by Id",
  inputSchema,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: { id: string; data: UpdateMediaRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMediaByIdValidate(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(ValidateMediaUpdateTool);
