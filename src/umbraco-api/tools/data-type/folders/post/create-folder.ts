import { CreateFolderRequestModel } from "@/umbraco-api/schemas/index.js";
import { postDataTypeFolderBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const CreateDataTypeFolderTool = {
  name: "create-data-type-folder",
  description: "Creates a new data type folder",
  inputSchema: postDataTypeFolderBody.shape,
  outputSchema: createdIdOutputShape,
  slices: ['create', 'folders'],
  handler: (async (model: CreateFolderRequestModel) => {
    return executeCreateApiCallWithId((client) => 
      client.postDataTypeFolder(model, CAPTURE_RAW_HTTP_RESPONSE),
      model.id
    );
  }),
} satisfies ToolDefinition<typeof postDataTypeFolderBody.shape, CreatedIdOutputShape>;

export default withStandardDecorators(CreateDataTypeFolderTool);
