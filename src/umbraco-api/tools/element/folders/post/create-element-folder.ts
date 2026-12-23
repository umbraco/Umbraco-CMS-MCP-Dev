import { CreateFolderRequestModel } from "@/umbraco-api/schemas/index.js";
import { postElementFolderBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../../constants.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createdIdOutputShape,
  executeCreateApiCallWithId,
  type CreatedIdOutputShape,
} from "../../../shared/location-output.js";

const CreateElementFolderTool = {
  name: "create-element-folder",
  description: "Creates a new element folder",
  inputSchema: postElementFolderBody.shape,
  outputSchema: createdIdOutputShape,
  slices: ['create', 'folders'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Create),
  handler: (async (model: CreateFolderRequestModel) => {
    return executeCreateApiCallWithId((client) =>
      client.postElementFolder(model, CAPTURE_RAW_HTTP_RESPONSE),
      model.id
    );
  }),
} satisfies ToolDefinition<typeof postElementFolderBody.shape, CreatedIdOutputShape>;

export default withStandardDecorators(CreateElementFolderTool);
