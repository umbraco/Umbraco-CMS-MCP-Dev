import { MoveDocumentBlueprintRequestModel } from "@/umbraco-api/schemas/moveDocumentBlueprintRequestModel.js";
import {
  putDocumentBlueprintByIdMoveParams,
  putDocumentBlueprintByIdMoveBody,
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

const moveDocumentBlueprintSchema = z.object({
  id: putDocumentBlueprintByIdMoveParams.shape.id,
  data: z.object(putDocumentBlueprintByIdMoveBody.shape),
});

type MoveDocumentBlueprintParams = z.infer<typeof moveDocumentBlueprintSchema>;

const MoveDocumentBlueprintTool = {
  name: "move-document-blueprint",
  description: "Moves a document blueprint by Id",
  inputSchema: moveDocumentBlueprintSchema.shape,
  outputSchema: emptyOutputShape,
  annotations: {},
  slices: ['move'],
  handler: (async (model: MoveDocumentBlueprintParams) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentBlueprintByIdMove(
        model.id,
        model.data as MoveDocumentBlueprintRequestModel,
        CAPTURE_RAW_HTTP_RESPONSE
      )
    );
  }),
} satisfies ToolDefinition<typeof moveDocumentBlueprintSchema.shape, EmptyOutputShape>;

export default withStandardDecorators(MoveDocumentBlueprintTool);
