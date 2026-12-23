import { postElementValidateBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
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

const ValidateElementTool = {
  name: "validate-element",
  description: "Validates a create element model, using the Umbraco API.",
  inputSchema: postElementValidateBody.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    readOnlyHint: true,
  },
  slices: ['validate'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Create),
  handler: (async (model: z.infer<typeof postElementValidateBody>) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postElementValidate(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postElementValidateBody.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateElementTool);
