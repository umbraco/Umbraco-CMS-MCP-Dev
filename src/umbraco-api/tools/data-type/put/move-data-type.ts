import { MoveDataTypeRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putDataTypeByIdMoveParams,
  putDataTypeByIdMoveBody,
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
} from "../../shared/void-output.js";

const moveDataTypeSchema = {
  id: putDataTypeByIdMoveParams.shape.id,
  body: z.object(putDataTypeByIdMoveBody.shape),
};

const MoveDataTypeTool = {
  name: "move-data-type",
  description: "Move a data type by Id",
  inputSchema: moveDataTypeSchema,
  outputSchema: emptyOutputShape,
  slices: ['move'],
  handler: (async ({ id, body }: { id: string; body: MoveDataTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) => 
      client.putDataTypeByIdMove(id, body, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof moveDataTypeSchema, EmptyOutputShape>;

export default withStandardDecorators(MoveDataTypeTool);
