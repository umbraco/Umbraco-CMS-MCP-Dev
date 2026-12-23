import { postUserCurrentAvatarBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const UploadUserCurrentAvatarTool = {
  name: "upload-user-current-avatar",
  description: "Uploads an avatar for the current authenticated user",
  inputSchema: postUserCurrentAvatarBody.shape,
  outputSchema: emptyOutputShape,
  slices: ['current-user'],
  handler: (async ({ file }: { file: { id: string } }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postUserCurrentAvatar({ file }, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof postUserCurrentAvatarBody.shape, EmptyOutputShape>;

export default withStandardDecorators(UploadUserCurrentAvatarTool);
