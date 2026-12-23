import { putRecycleBinElementFolderByIdRestoreParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../../constants.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";
import {
  emptyOutputShape,
  executeVoidApiCallWithEmptyOutput,
  type EmptyOutputShape,
} from "../../../shared/void-output.js";

const RestoreElementFolderTool = {
  name: "restore-element-folder",
  description: "Restores an element folder from the recycle bin",
  inputSchema: putRecycleBinElementFolderByIdRestoreParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {},
  slices: ['move', 'recycle-bin', 'folders'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Delete),
  handler: (async ({ id }: { id: string }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putRecycleBinElementFolderByIdRestore(id, { target: null }, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof putRecycleBinElementFolderByIdRestoreParams.shape, EmptyOutputShape>;

export default withStandardDecorators(RestoreElementFolderTool);
