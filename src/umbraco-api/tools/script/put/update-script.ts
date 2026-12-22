import { UpdateScriptRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putScriptByPathBody,
  putScriptByPathParams,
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

const updateScriptSchema = {
  path: putScriptByPathParams.shape.path,
  data: z.object(putScriptByPathBody.shape),
};

const UpdateScriptTool = {
  name: "update-script",
  description: "Updates a script by path",
  inputSchema: updateScriptSchema,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (model: { path: string; data: UpdateScriptRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putScriptByPath(model.path, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateScriptSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateScriptTool);
