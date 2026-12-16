import { putElementByIdPublishBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { UmbracoElementPermissions } from "../constants.js";
import {
  type ToolDefinition,
  CAPTURE_RAW_HTTP_RESPONSE,
  executeVoidApiCall,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

const inputSchema = {
  id: z.guid(),
  data: z.object(putElementByIdPublishBody.shape),
};

const PublishElementTool = {
  name: "publish-element",
  description: `Publishes an element by Id. IMPORTANT: If workflow approval is required, use the initiate-workflow-action function instead.
  This function bypasses approval workflows and publishes directly to the live site.
  When the culture is not provided, the default culture is null.
  When the schedule is not provided, the default schedule is null.`,
  inputSchema: inputSchema,
  annotations: {},
  slices: ['publish'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes(UmbracoElementPermissions.Publish),
  handler: (async (model: z.infer<z.ZodObject<typeof inputSchema>>) => {
    // If no publish schedules are provided, set the default to publish to all cultures
    if (!model.data.publishSchedules) {
      model.data.publishSchedules = [{ culture: null }];
    }

    return executeVoidApiCall((client) =>
      client.putElementByIdPublish(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema>;

export default withStandardDecorators(PublishElementTool);
