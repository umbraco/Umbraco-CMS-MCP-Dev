import { SortingRequestModel } from "@/umbraco-api/schemas/index.js";
import { putMediaSortBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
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

const SortMediaTool = {
  name: "sort-media",
  description: "Sorts the order of media items under a parent.",
  inputSchema: putMediaSortBody.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['sort'],
  handler: (async (model: SortingRequestModel) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putMediaSort(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof putMediaSortBody.shape, EmptyOutputShape>;

export default withStandardDecorators(SortMediaTool);
