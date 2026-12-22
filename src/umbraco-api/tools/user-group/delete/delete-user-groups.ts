import { DeleteUserGroupsRequestModel } from "@/umbraco-api/schemas/index.js";
import { deleteUserGroupBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteUserGroupsTool = {
  name: "delete-user-groups",
  description: "Deletes all user groups",
  inputSchema: deleteUserGroupBody.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete'],
  handler: (async (model: DeleteUserGroupsRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteUserGroup(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteUserGroupBody.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteUserGroupsTool);
