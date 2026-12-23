import { deleteUserAvatarByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const DeleteUserAvatarByIdTool = {
  name: "delete-user-avatar-by-id",
  description: "Deletes an avatar for a specific user by ID (admin only or self-service)",
  inputSchema: deleteUserAvatarByIdParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete'],
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteUserAvatarById(id, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof deleteUserAvatarByIdParams.shape, EmptyOutputShape>;

export default withStandardDecorators(DeleteUserAvatarByIdTool);
