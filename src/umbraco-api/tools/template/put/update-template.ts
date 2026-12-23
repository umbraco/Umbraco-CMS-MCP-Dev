import { UpdateTemplateRequestModel } from "@/umbraco-api/schemas/index.js";
import { putTemplateByIdBody, putTemplateByIdParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const updateTemplateSchema = z.object({
  id: putTemplateByIdParams.shape.id,
  data: z.object(putTemplateByIdBody.shape),
});

const UpdateTemplateTool = {
  name: "update-template",
  description: "Updates a template by Id",
  inputSchema: updateTemplateSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateTemplateRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putTemplateById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateTemplateSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateTemplateTool);
