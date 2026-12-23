import { CreateFolderRequestModel } from "@/umbraco-api/schemas/index.js";
import { postDocumentBlueprintFolderBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const CreateDocumentBlueprintFolderTool = {
  name: "create-document-blueprint-folder",
  description: "Creates a new document blueprint folder",
  inputSchema: postDocumentBlueprintFolderBody.shape,
  outputSchema: createdIdOutputShape,
  slices: ['create', 'folders'],
  handler: (async (model: CreateFolderRequestModel) => {
    return executeCreateApiCallWithId((client) =>
      client.postDocumentBlueprintFolder(model, CAPTURE_RAW_HTTP_RESPONSE),
      model.id
    );
  }),
} satisfies ToolDefinition<typeof postDocumentBlueprintFolderBody.shape, CreatedIdOutputShape>;

export default withStandardDecorators(CreateDocumentBlueprintFolderTool);
