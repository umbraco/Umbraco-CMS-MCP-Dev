import { UpdateDataTypeRequestModel } from "@/umbraco-api/schemas/index.js";
import {
  putDataTypeByIdBody,
  putDataTypeByIdParams,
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

const updateDataTypeSchema = {
  id: putDataTypeByIdParams.shape.id,
  data: z.object(putDataTypeByIdBody.shape),
};

const UpdateDataTypeTool = {
  name: "update-data-type",
  description: "Updates a data type by Id",
  inputSchema: updateDataTypeSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  handler: (async (model: { id: string; data: UpdateDataTypeRequestModel }) => {
    return executeVoidApiCallWithEmptyOutput((client) => 
      client.putDataTypeById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof updateDataTypeSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateDataTypeTool);
