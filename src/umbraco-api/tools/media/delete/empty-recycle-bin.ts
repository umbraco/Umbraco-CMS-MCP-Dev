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

const EmptyRecycleBinTool = {
  name: "empty-media-recycle-bin",
  description: "Empties the media recycle bin.",
  inputSchema: {},
  outputSchema: emptyOutputShape,
  annotations: {
    destructiveHint: true,
  },
  slices: ['delete', 'recycle-bin'],
  handler: (async () => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.deleteRecycleBinMedia(CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<{}, EmptyOutputShape>;

export default withStandardDecorators(EmptyRecycleBinTool);
