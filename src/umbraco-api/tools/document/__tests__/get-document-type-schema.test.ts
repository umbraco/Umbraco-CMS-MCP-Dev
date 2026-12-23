import { jest } from "@jest/globals";
import GetDocumentTypeSchemaTool, {
  documentTypeSchemaOutputSchema,
} from "../get/get-document-type-schema.js";
import { UmbracoManagementClient } from "@umb-management-client";
import { setUmbracoVersion } from "../../../runtime-context.js";
import { createMockRequestHandlerExtra } from "@umbraco-cms/mcp-server-sdk/testing";

// Partial client mocks stub only the methods each test exercises, so they cannot satisfy the
// full client type and are cast via `unknown`.
type ManagementClient = ReturnType<typeof UmbracoManagementClient.getClient>;

// Shape of the schema synthesized on <17.4 (only the fields these tests read).
type SynthesizedSchema = {
  title?: unknown;
  properties: Record<string, { editorAlias?: unknown; example?: unknown }>;
};

const DOC_TYPE_ID = "11111111-1111-1111-1111-111111111111";

describe("get-document-type-schema (wrapper)", () => {
  let clientSpy: jest.SpiedFunction<typeof UmbracoManagementClient.getClient>;

  beforeEach(() => {
    clientSpy = jest.spyOn(UmbracoManagementClient, "getClient");
  });

  afterEach(() => {
    clientSpy.mockRestore();
    setUmbracoVersion("17.4.0");
  });

  it("on 17.4+ delegates to the Schema-API endpoint and returns its response", async () => {
    setUmbracoVersion("17.4.0");
    const fakeSchema = { "/document-type/x": { root: { type: "object" } } };
    clientSpy.mockReturnValue({
      getDocumentTypeByIdSchema: jest.fn(async () => ({ data: fakeSchema })),
    } as unknown as ManagementClient);

    const result = await GetDocumentTypeSchemaTool.handler(
      { id: DOC_TYPE_ID },
      createMockRequestHandlerExtra()
    );

    expect(result.structuredContent).toEqual({ schema: fakeSchema });
    expect(documentTypeSchemaOutputSchema.safeParse(result.structuredContent).success).toBe(true);
  });

  it("on 17.4+ returns an error result carrying ProblemDetails when the document type is missing", async () => {
    setUmbracoVersion("17.4.0");
    const problemDetails = {
      type: "Error",
      title: "Not Found",
      status: 404,
      detail: "The specified document type was not found",
      operationStatus: "NotFound",
    };
    clientSpy.mockReturnValue({
      getDocumentTypeByIdSchema: jest.fn(async () => ({
        status: 404,
        statusText: "Not Found",
        data: problemDetails,
      })),
    } as unknown as ManagementClient);

    const result = await GetDocumentTypeSchemaTool.handler(
      { id: DOC_TYPE_ID },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual(problemDetails);
  });

  it("on <17.4 synthesizes a schema by walking document type properties", async () => {
    setUmbracoVersion("17.3.0");

    const docType = {
      id: DOC_TYPE_ID,
      alias: "blogPost",
      name: "Blog Post",
      description: null,
      properties: [
        {
          alias: "title",
          name: "Title",
          description: null,
          dataType: { id: "22222222-2222-2222-2222-222222222222" },
        },
      ],
    };
    const dataType = {
      id: "22222222-2222-2222-2222-222222222222",
      name: "Textbox",
      editorAlias: "Umbraco.TextBox",
      editorUiAlias: "Umb.PropertyEditorUi.TextBox",
    };

    clientSpy.mockReturnValue({
      getDocumentTypeById: jest.fn(async () => docType),
      getDataTypeById: jest.fn(async () => dataType),
    } as unknown as ManagementClient);

    const result = await GetDocumentTypeSchemaTool.handler(
      { id: DOC_TYPE_ID },
      createMockRequestHandlerExtra()
    );

    expect(documentTypeSchemaOutputSchema.safeParse(result.structuredContent).success).toBe(true);
    const synthesized = result.structuredContent!.schema as SynthesizedSchema;
    expect(synthesized.title).toBe("Blog Post");
    expect(synthesized.properties.title.editorAlias).toBe("Umbraco.TextBox");
    expect(synthesized.properties.title.example).toBe("some string");
  });
});
