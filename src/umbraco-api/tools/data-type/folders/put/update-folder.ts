import {
  putDataTypeFolderByIdParams,
  putDataTypeFolderByIdBody,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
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

const updateDataTypeFolderSchema = {
  id: putDataTypeFolderByIdParams.shape.id,
  data: z.object(putDataTypeFolderByIdBody.shape),
};

const UpdateDataTypeFolderTool = {
  name: "update-data-type-folder",
  description: "Updates a data type folder by Id",
  inputSchema: updateDataTypeFolderSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update', 'folders'],
  handler: (async (model: { id: string; data: { name: string } }) => {
    return executeVoidApiCallWithEmptyOutput((client) => 
      client.putDataTypeFolderById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateDataTypeFolderSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateDataTypeFolderTool);
