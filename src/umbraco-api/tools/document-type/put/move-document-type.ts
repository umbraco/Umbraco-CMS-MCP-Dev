import { MoveDocumentTypeRequestModel } from "@/umbraco-api/schemas/moveDocumentTypeRequestModel.js";
import {
  putDocumentTypeByIdMoveParams,
  putDocumentTypeByIdMoveBody,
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

const moveDocumentTypeSchema = {
  id: putDocumentTypeByIdMoveParams.shape.id,
  data: z.object(putDocumentTypeByIdMoveBody.shape),
};

const MoveDocumentTypeTool = {
  name: "move-document-type",
  description: "Move a document type to a new location",
  inputSchema: moveDocumentTypeSchema,
  outputSchema: emptyOutputShape,
  slices: ['move'],
  handler: (async (model: { id: string; data: MoveDocumentTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentTypeByIdMove(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof moveDocumentTypeSchema, EmptyOutputShape>;

export default withStandardDecorators(MoveDocumentTypeTool);
