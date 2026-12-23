import {
  putElementByIdParams,
  putElementByIdBody,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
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

const inputSchema = {
  id: putElementByIdParams.shape.id,
  data: z.object(putElementByIdBody.shape),
};

const UpdateElementTool = {
  name: "update-element",
  description: `Updates an element by Id. USE AS LAST RESORT ONLY.

  IMPORTANT: Prefer update-element-properties for changing individual property values — it is simpler and safer because it preserves everything else.

  Only use this tool when you must replace the element's values/variants wholesale, or change variant-level data the properties tool cannot handle.

  If you must use this tool:
  - Always read the current element first with get-element-by-id.
  - Send the full set of values AND variants — they are replaced wholesale, so any value or variant you omit is removed.
  - Include one variant entry per existing culture; do not drop variants you aren't changing.`,
  inputSchema: inputSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['update'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Update),
  handler: (async (model: z.infer<z.ZodObject<typeof inputSchema>>) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putElementById(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(UpdateElementTool);
