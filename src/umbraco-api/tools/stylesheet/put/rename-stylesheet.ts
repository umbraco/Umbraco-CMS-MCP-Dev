import { RenameStylesheetRequestModel } from "@/umbraco-api/schemas/index.js";
import { putStylesheetByPathRenameParams, putStylesheetByPathRenameBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const renameStylesheetSchema = z.object({
  ...putStylesheetByPathRenameParams.shape,
  ...putStylesheetByPathRenameBody.shape,
});

const RenameStylesheetTool = {
  name: "rename-stylesheet",
  description: `Renames a stylesheet`,
  inputSchema: renameStylesheetSchema.shape,
  outputSchema: renamedPathOutputShape,
  annotations: { idempotentHint: true },
  slices: ['rename'],
  handler: (async (model: { path: string } & RenameStylesheetRequestModel) => {
    const { path, ...renameModel } = model;

    // URL encode the path to handle forward slashes properly
    const normalizedPath = encodeURIComponent(path);

    return executeRenameApiCallWithPath((client) =>
      client.putStylesheetByPathRename(normalizedPath, renameModel, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof renameStylesheetSchema.shape, RenamedPathOutputShape>;

export default withStandardDecorators(RenameStylesheetTool);
