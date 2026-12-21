import { putDocumentByIdPublishBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoDocumentPermissions } from "../constants.js";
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
  id: z.guid(),
  data: z.object(putDocumentByIdPublishBody.shape),
};

const PublishDocumentTool = {
  name: "publish-document",
  description: `Publishes a document by Id. IMPORTANT: If workflow approval is required, use the initiate-workflow-action function instead.
  This function bypasses approval workflows and publishes directly to the live site.
  When the culture is not provided, the default culture is null.
  When the schedule is not provided, the default schedule is null.`,
  inputSchema: inputSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['publish'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoDocumentPermissions.Publish),
  handler: (async (model: z.infer<z.ZodObject<typeof inputSchema>>) => {
    // If no publish schedules are provided, set the default to publish to all cultures
    if (!model.data.publishSchedules) {
      model.data.publishSchedules = [{ culture: null }];
    }

    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentByIdPublish(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(PublishDocumentTool);
