import {
  putDataTypeFolderByIdMoveParams,
  putDataTypeFolderByIdMoveBody,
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

const moveDataTypeFolderSchema = {
  id: putDataTypeFolderByIdMoveParams.shape.id,
  data: z.object(putDataTypeFolderByIdMoveBody.shape),
};

const MoveDataTypeFolderTool = {
  name: "move-data-type-folder",
  description: `Moves a data type folder (and everything inside it) to a new parent folder.
  Set data.target to { id: "<folder-id>" } to move into another data type folder, or to null to move it to the root.`,
  inputSchema: moveDataTypeFolderSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['move', 'folders'],
  handler: (async (model: { id: string; data: z.infer<typeof putDataTypeFolderByIdMoveBody> }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDataTypeFolderByIdMove(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof moveDataTypeFolderSchema, EmptyOutputShape>;

export default withStandardDecorators(MoveDataTypeFolderTool);
