import { UpdateCurrentUserRequestModel } from "@/umbraco-api/schemas/updateCurrentUserRequestModel.js";
import { putUserCurrentProfileBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const UpdateUserCurrentProfileTool = {
  name: "update-user-current-profile",
  description: "Updates the profile of the current authenticated user (e.g. the preferred UI language)",
  inputSchema: putUserCurrentProfileBody.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['current-user'],
  handler: (async (model: UpdateCurrentUserRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putUserCurrentProfile(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof putUserCurrentProfileBody.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateUserCurrentProfileTool);
