import { putElementFolderByIdMoveBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const inputSchema = {
  id: z.guid(),
  data: z.object(putElementFolderByIdMoveBody.shape),
};

const MoveElementFolderTool = {
  name: "move-element-folder",
  description: "Moves an element folder to a new location",
  inputSchema: inputSchema,
  outputSchema: emptyOutputShape,
  annotations: {},
  slices: ['move', 'folders'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Move),
  handler: (async (model: z.infer<z.ZodObject<typeof inputSchema>>) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putElementFolderByIdMove(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(MoveElementFolderTool);
