import { getLogViewerValidateLogsSizeQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { GetLogViewerValidateLogsSizeParams } from "@/umbraco-api/schemas/index.js";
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

const GetLogViewerValidateLogsSizeTool = {
  name: "get-log-viewer-validate-logs-size",
  description: "Validates the size of the logs, for the given start and end date, or the lase day if not provided",
  inputSchema: getLogViewerValidateLogsSizeQueryParams.shape,
  outputSchema: emptyOutputShape,
  annotations: {
    readOnlyHint: true,
  },
  slices: ['diagnostics'],
  handler: (async (model: GetLogViewerValidateLogsSizeParams) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.getLogViewerValidateLogsSize(model, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof getLogViewerValidateLogsSizeQueryParams.shape, EmptyOutputShape>;

export default withStandardDecorators(GetLogViewerValidateLogsSizeTool);
