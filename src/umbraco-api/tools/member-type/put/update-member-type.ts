import { UpdateMemberTypeRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putMemberTypeByIdBody,
  putMemberTypeByIdParams,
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
  id: putMemberTypeByIdParams.shape.id,
  data: z.object(putMemberTypeByIdBody.shape),
});

const UpdateMemberTypeTool = {
  name: "update-member-type",
  description: "Updates a member type by id",
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateMemberTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMemberTypeById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateMemberTypeTool);
