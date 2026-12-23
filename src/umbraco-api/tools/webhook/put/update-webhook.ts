import { UpdateWebhookRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putWebhookByIdBody,
  putWebhookByIdParams,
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

const updateWebhookSchema = z.object({
  id: putWebhookByIdParams.shape.id,
  data: z.object(putWebhookByIdBody.shape),
});

const UpdateWebhookTool = {
  name: "update-webhook",
  description: "Updates a webhook by id",
  inputSchema: updateWebhookSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateWebhookRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putWebhookById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateWebhookSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateWebhookTool);
