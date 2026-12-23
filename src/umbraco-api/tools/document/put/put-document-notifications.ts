import {
  putDocumentByIdNotificationsParams,
  putDocumentByIdNotificationsBody,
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

const inputSchema = {
  id: putDocumentByIdNotificationsParams.shape.id,
  data: z.object(putDocumentByIdNotificationsBody.shape),
};

const PutDocumentNotificationsTool = {
  name: "put-document-notifications",
  description: "Updates the notifications for a document by Id.",
  inputSchema: inputSchema,
  outputSchema: emptyOutputShape,
  annotations: {
    idempotentHint: true,
  },
  slices: ['notifications'],
  handler: (async (model: z.infer<z.ZodObject<typeof inputSchema>>) => {
    return executeVoidApiCallWithEmptyOutput((client) =>
      client.putDocumentByIdNotifications(model.id, model.data, CAPTURE_RAW_HTTP_RESPONSE)
    );
  }),
} satisfies ToolDefinition<typeof inputSchema, EmptyOutputShape>;

export default withStandardDecorators(PutDocumentNotificationsTool);
