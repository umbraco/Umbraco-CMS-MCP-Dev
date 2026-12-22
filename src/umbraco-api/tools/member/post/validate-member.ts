import { postMemberValidateBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { CreateMemberRequestModel } from "@/umbraco-api/schemas/index.js";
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

const ValidateMemberTool = {
  name: "validate-member",
  description: `Validates member data before creation using the Umbraco API.
  Use this endpoint to validate member data structure, properties, and business rules before attempting to create a new member.`,
  inputSchema: postMemberValidateBody.shape,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: CreateMemberRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postMemberValidate(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postMemberValidateBody.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateMemberTool);
