import { UpdateUserDataRequestModel } from "@/umbraco-api/schemas/index.js";
import { putUserDataBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const UpdateUserDataTool = {
  name: "update-user-data",
  description: "Updates an existing user data record",
  inputSchema: putUserDataBody.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update'],
  handler: (async (body: UpdateUserDataRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putUserData(body, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof putUserDataBody.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateUserDataTool);