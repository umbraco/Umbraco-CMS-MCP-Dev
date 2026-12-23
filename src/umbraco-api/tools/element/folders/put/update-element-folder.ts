import {
  putElementFolderByIdParams,
  putElementFolderByIdBody,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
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

const updateElementFolderSchema = z.object({
  id: putElementFolderByIdParams.shape.id,
  data: z.object(putElementFolderByIdBody.shape),
});

type UpdateElementFolderParams = z.infer<typeof updateElementFolderSchema>;

const UpdateElementFolderTool = {
  name: "update-element-folder",
  description: "Updates an element folder",
  inputSchema: updateElementFolderSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: { idempotentHint: true },
  slices: ['update', 'folders'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Update),
  handler: (async ({ id, data }: UpdateElementFolderParams) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putElementFolderById(id, data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateElementFolderSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(UpdateElementFolderTool);
