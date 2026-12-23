import { UpdateStylesheetRequestModel } from "@/umbraco-api/schemas/index.js";
import { putStylesheetByPathParams, putStylesheetByPathBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const updateStylesheetSchema = z.object({
  ...putStylesheetByPathParams.shape,
  ...putStylesheetByPathBody.shape,
  content: putStylesheetByPathBody.shape.content.describe("[raw]"),
});

const UpdateStylesheetTool = {
  name: "update-stylesheet",
  description: "Updates a stylesheet by path",
  inputSchema: updateStylesheetSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { path: string } & UpdateStylesheetRequestModel) => {
    const { path, ...updateModel } = model;
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putStylesheetByPath(path, updateModel, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateStylesheetSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateStylesheetTool);
