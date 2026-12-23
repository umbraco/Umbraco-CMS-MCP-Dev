import { UpdatePartialViewRequestModel } from "@/umbraco-api/schemas/index.js";
import { putPartialViewByPathParams, putPartialViewByPathBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const updatePartialViewSchema = z.object({
  path: putPartialViewByPathParams.shape.path,
  data: z.object(putPartialViewByPathBody.shape),
});

const UpdatePartialViewTool = {
  name: "update-partial-view",
  description: "Updates a partial view",
  inputSchema: updatePartialViewSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  handler: (async (model: { path: string; data: UpdatePartialViewRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putPartialViewByPath(model.path, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updatePartialViewSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdatePartialViewTool);