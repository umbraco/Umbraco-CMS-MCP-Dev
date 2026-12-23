import { CreateFolderRequestModel } from "@/umbraco-api/schemas/index.js";
import { postDocumentTypeFolderBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const CreateDocumentTypeFolderTool = {
  name: "create-document-type-folder",
  description: "Creates a new document type folder",
  inputSchema: postDocumentTypeFolderBody.shape,
  outputSchema: createdIdOutputShape,
  slices: ['create', 'folders'],
  handler: (async (model: CreateFolderRequestModel) => {
    return executeCreateApiCallWithId((client) =>
      client.postDocumentTypeFolder(model, CAPTURE_RAW_HTTP_RESPONSE),
      model.id
    );
  }),
} satisfies ToolDefinition<typeof postDocumentTypeFolderBody.shape, CreatedIdOutputShape>;

export default withStandardDecorators(CreateDocumentTypeFolderTool);
