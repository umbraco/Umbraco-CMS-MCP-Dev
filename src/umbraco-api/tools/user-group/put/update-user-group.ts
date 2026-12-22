import { UpdateUserGroupRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putUserGroupByIdBody,
  putUserGroupByIdParams,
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

const updateUserGroupSchema = z.object({
  id: putUserGroupByIdParams.shape.id,
  data: z.object(putUserGroupByIdBody.shape),
});

const UpdateUserGroupTool = {
  name: "update-user-group",
  description: "Updates a user group by Id",
  inputSchema: updateUserGroupSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateUserGroupRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putUserGroupById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateUserGroupSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateUserGroupTool);
