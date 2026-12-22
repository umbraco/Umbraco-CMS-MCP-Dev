import { UpdateMemberGroupRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putMemberGroupByIdBody,
  putMemberGroupByIdParams,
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
  id: putMemberGroupByIdParams.shape.id,
  data: z.object(putMemberGroupByIdBody.shape),
};

const UpdateMemberGroupTool = {
  name: "update-member-group",
  description: "Updates a member group by Id",
  inputSchema: inputSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateMemberGroupRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMemberGroupById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateMemberGroupTool);
