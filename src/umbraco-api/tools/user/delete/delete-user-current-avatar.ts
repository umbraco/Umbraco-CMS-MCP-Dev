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

const DeleteUserCurrentAvatarTool = {
  name: "delete-user-current-avatar",
  description: "Deletes the avatar for the current authenticated user",
  inputSchema: {},
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['current-user'],
  handler: (async () => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteUserCurrentAvatar(CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<{}, EmptyOutputShape>;

export default withStandardDecorators(DeleteUserCurrentAvatarTool);
