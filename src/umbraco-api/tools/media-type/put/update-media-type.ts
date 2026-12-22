import { UpdateMediaTypeRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putMediaTypeByIdParams,
  putMediaTypeByIdBody,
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
  id: putMediaTypeByIdParams.shape.id,
  data: z.object(putMediaTypeByIdBody.shape),
});

const UpdateMediaTypeTool = {
  name: "update-media-type",
  description: "Updates a media type by Id",
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateMediaTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMediaTypeById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateMediaTypeTool);
