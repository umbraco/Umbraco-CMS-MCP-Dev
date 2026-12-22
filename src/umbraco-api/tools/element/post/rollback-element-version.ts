import { postElementVersionByIdRollbackParams, postElementVersionByIdRollbackQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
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

// Combined schema for both path params and query params
const rollbackElementVersionSchema = postElementVersionByIdRollbackParams.merge(
  postElementVersionByIdRollbackQueryParams
);

const RollbackElementVersionTool = {
  name: "rollback-element-version",
  description: "Rollback an element to a specific version",
  inputSchema: rollbackElementVersionSchema.shape,
  outputSchema: emptyOutputShape,
  slices: ['rollback'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Rollback),
  handler: (async ({ id, culture }: { id: string; culture?: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.postElementVersionByIdRollback(id, { culture }, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof rollbackElementVersionSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(RollbackElementVersionTool);
