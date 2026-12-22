import {
  putMediaTypeFolderByIdParams,
  putMediaTypeFolderByIdBody,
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
} from "../../../shared/void-output.js";

const inputSchema = z.object({
  id: putMediaTypeFolderByIdParams.shape.id,
  data: z.object(putMediaTypeFolderByIdBody.shape),
});

const UpdateMediaTypeFolderTool = {
  name: "update-media-type-folder",
  description: "Updates a media type folder by Id",
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update', 'folders'],
  handler: (async (model: { id: string; data: { name: string } }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMediaTypeFolderById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateMediaTypeFolderTool);
