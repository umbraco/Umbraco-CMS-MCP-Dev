import { postUserAvatarByIdParams, postUserAvatarByIdBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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
  ...postUserAvatarByIdParams.shape,
  ...postUserAvatarByIdBody.shape
});

const UploadUserAvatarByIdTool = {
  name: "upload-user-avatar-by-id",
  description: "Uploads an avatar for a specific user by ID (admin only or self-service)",
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  slices: ['update'],
  handler: (async ({ id, file }: { id: string; file: { id: string } }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postUserAvatarById(id, { file }, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UploadUserAvatarByIdTool);
