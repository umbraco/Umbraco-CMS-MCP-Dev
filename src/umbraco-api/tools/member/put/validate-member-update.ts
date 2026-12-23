import { UpdateMemberRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putMemberByIdValidateBody,
  putMemberByIdValidateParams,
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

const inputSchema = z.object({
  id: putMemberByIdValidateParams.shape.id,
  data: z.object(putMemberByIdValidateBody.shape),
});

const ValidateMemberUpdateTool = {
  name: "validate-member-update",
  description: `Validates member data before updating using the Umbraco API.
  Use this endpoint to validate member data structure, properties, and business rules before attempting to update an existing member.`,
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { readOnlyHint: true },
  slices: ['validate'],
  handler: (async (model: { id: string; data: UpdateMemberRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMemberByIdValidate(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(ValidateMemberUpdateTool);
