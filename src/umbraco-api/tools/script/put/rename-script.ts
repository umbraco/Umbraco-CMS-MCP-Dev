import { RenameScriptRequestModel } from "@/umbraco-api/schemas/index.js";
import { z } from "zod";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";
import {
  renamedPathOutputShape,
  executeRenameApiCallWithPath,
  type RenamedPathOutputShape,
} from "../../shared/location-output.js";

const renameScriptSchema = z.object({
  name: z.string().min(1, "Current script name is required"),
  folderPath: z.string().optional().describe("Path to the folder containing the script (optional, leave empty for root)"),
  newName: z.string().min(1, "New script name is required")
});

type RenameScriptSchema = z.infer<typeof renameScriptSchema>;

const RenameScriptTool = {
  name: "rename-script",
  description: "Renames a script by name and folder path",
  inputSchema: renameScriptSchema.shape,
  outputSchema: renamedPathOutputShape,
  annotations: { idempotentHint: true },
  slices: ['rename'],
  handler: (async (model: RenameScriptSchema) => {
    // Ensure script names have .js extension
    const currentName = model.name.endsWith('.js') ? model.name : `${model.name}.js`;
    const newName = model.newName.endsWith('.js') ? model.newName : `${model.newName}.js`;

    // Construct the full path for the current script
    const normalizedFolderPath = model.folderPath && !model.folderPath.startsWith('/')
      ? `/${model.folderPath}`
      : model.folderPath;

    const fullPath = normalizedFolderPath
      ? `${normalizedFolderPath}/${currentName}`
      : `/${currentName}`;

    // URL encode the path to handle forward slashes properly
    const encodedPath = encodeURIComponent(fullPath);

    const renameModel: RenameScriptRequestModel = {
      name: newName
    };

    return executeRenameApiCallWithPath((client) =>
      client.putScriptByPathRename(encodedPath, renameModel, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof renameScriptSchema.shape, RenamedPathOutputShape>;

export default withStandardDecorators(RenameScriptTool);
