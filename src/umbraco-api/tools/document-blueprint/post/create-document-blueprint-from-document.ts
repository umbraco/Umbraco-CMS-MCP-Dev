import { UmbracoManagementClient } from "@umb-management-client";
import { CreateDocumentBlueprintFromDocumentRequestModel, CurrentUserResponseModel, ProblemDetails } from "@/umbraco-api/schemas/index.js";
import { z } from "zod";
import {
  type ToolDefinition,
  createToolResult,
  createToolResultError,
  toProblemDetails,
  withStandardDecorators,
  type HttpResponse,
} from "@umbraco-cms/mcp-server-sdk";

// Note: The Umbraco API schema includes a 'parent' parameter, but testing shows it is not
// respected by the API - blueprints created from documents are always created at the root level.
// Therefore we exclude the parent parameter from this tool to avoid confusion.
const createDocumentBlueprintFromDocumentSchema = z.object({
  document: z.object({
    id: z.guid()
  }),
  id: z.guid().optional(),
  name: z.string()
});

// `id` is optional: if Umbraco sends no Location header and the caller supplied
// no id, the blueprint still exists but its id is unknown. Leaving it out keeps
// that a success; an empty string would fail z.guid() output validation and turn
// a completed create into an error result, inviting a duplicate on retry.
export const createDocumentBlueprintFromDocumentOutputSchema = z.object({
  id: z.guid().optional(),
});

type CreateDocumentBlueprintFromDocumentModel = z.infer<typeof createDocumentBlueprintFromDocumentSchema>;

const CreateDocumentBlueprintFromDocumentTool = {
  name: "create-document-blueprint-from-document",
  description: `Create a new document blueprint from an existing document
  Use this to create a blueprint template based on an existing document, preserving its structure and content for reuse.

  Note: Blueprints created from documents are always created at the root level. Use the move-document-blueprint tool to relocate them to folders after creation if needed.`,
  inputSchema: createDocumentBlueprintFromDocumentSchema.shape,
  outputSchema: createDocumentBlueprintFromDocumentOutputSchema.shape,
  slices: ['create'],
  enabled: (user: CurrentUserResponseModel) => user.fallbackPermissions.includes("Umb.Document.CreateBlueprint"),
  handler: (async (model: CreateDocumentBlueprintFromDocumentModel) => {
    const payload: CreateDocumentBlueprintFromDocumentRequestModel = {
      document: model.document,
      id: model.id ?? undefined,
      name: model.name,
      parent: undefined,
    };

    const client = UmbracoManagementClient.getClient();
    const response = await client.postDocumentBlueprintFromDocument(payload, {
      returnFullResponse: true,
      validateStatus: () => true,
    }) as unknown as HttpResponse<ProblemDetails | void>;

    if (response.status >= 200 && response.status < 300) {
      // Location header format: /umbraco/management/api/v1/document-blueprint/{id}
      const locationHeader = response.headers?.['location'] || response.headers?.['Location'];
      const idMatch = locationHeader?.match(/document-blueprint\/([a-f0-9-]+)$/i);
      const id = idMatch?.[1] ?? model.id;
      return createToolResult(id ? { id } : {});
    }

    return createToolResultError(toProblemDetails(response));
  }),
} satisfies ToolDefinition<typeof createDocumentBlueprintFromDocumentSchema.shape, typeof createDocumentBlueprintFromDocumentOutputSchema.shape>;

export default withStandardDecorators(CreateDocumentBlueprintFromDocumentTool);
