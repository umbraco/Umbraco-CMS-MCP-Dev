import { putMediaTypeByIdMoveBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { MoveMediaTypeRequestModel } from "@/umbraco-api/schemas/moveMediaTypeRequestModel.js";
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
  id: z.guid(),
  data: z.object(putMediaTypeByIdMoveBody.shape),
});

const MoveMediaTypeTool = {
  name: "move-media-type",
  description: "Move a media type to a new location",
  inputSchema: inputSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['move'],
  handler: (async (model: { id: string; data: MoveMediaTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMediaTypeByIdMove(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(MoveMediaTypeTool);
