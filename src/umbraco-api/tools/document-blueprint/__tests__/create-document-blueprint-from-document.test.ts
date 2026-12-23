import { jest } from "@jest/globals";
import CreateDocumentBlueprintFromDocumentTool from "../post/create-document-blueprint-from-document.js";
import { UmbracoManagementClient } from "@umb-management-client";
import { DocumentBuilder } from "../../document/__tests__/helpers/document-builder.js";
import { DocumentTestHelper } from "../../document/__tests__/helpers/document-test-helper.js";
import { DocumentBlueprintTestHelper } from "./helpers/document-blueprint-test-helper.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_DOCUMENT_NAME = "_Test Source Document";
const TEST_BLUEPRINT_NAME = "_Test Blueprint From Document";

describe("create-document-blueprint-from-document", () => {
  setupTestEnvironment();

  afterEach(async () => {
    await DocumentTestHelper.cleanup(TEST_DOCUMENT_NAME);
    await DocumentBlueprintTestHelper.cleanup(TEST_BLUEPRINT_NAME);
  });

  it("should create document blueprint from existing document", async () => {
    // Arrange: Create a source document
    const documentBuilder = await new DocumentBuilder()
      .withName(TEST_DOCUMENT_NAME)
      .withRootDocumentType()
      .create();

    const sourceDocument = documentBuilder.getCreatedItem();

    // Act: Create blueprint from document
    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      {
        id: undefined,
        name: TEST_BLUEPRINT_NAME,
        document: { id: sourceDocument.id }
      },
      createMockRequestHandlerExtra()
    );

    // Assert: Verify the response
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();

    // Verify the blueprint was created
    const createdBlueprint = await DocumentBlueprintTestHelper.findDocumentBlueprint(TEST_BLUEPRINT_NAME);
    expect(createdBlueprint).toBeDefined();
    expect(createdBlueprint?.name).toBe(TEST_BLUEPRINT_NAME);
    expect(result.structuredContent).toEqual({ id: createdBlueprint?.id });
  });

  it("should handle non-existent source document", async () => {
    // Act: Try to create blueprint from non-existent document
    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      {
        id: undefined,
        name: TEST_BLUEPRINT_NAME,
        document: { id: "00000000-0000-0000-0000-000000000000" }
      },
      createMockRequestHandlerExtra()
    );

    // Assert: Should handle gracefully
    expect(result).toMatchSnapshot();
  });

  it("should handle duplicate blueprint name", async () => {
    // Arrange: Create a source document and an initial blueprint
    const documentBuilder = await new DocumentBuilder()
      .withName(TEST_DOCUMENT_NAME)
      .withRootDocumentType()
      .create();

    const sourceDocument = documentBuilder.getCreatedItem();

    // First create a blueprint
    await CreateDocumentBlueprintFromDocumentTool.handler(
      {
        id: undefined,
        name: TEST_BLUEPRINT_NAME,
        document: { id: sourceDocument.id }
      },
      createMockRequestHandlerExtra()
    );

    // Act: Try to create another blueprint with the same name
    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      {
        id: undefined,
        name: TEST_BLUEPRINT_NAME,
        document: { id: sourceDocument.id }
      },
      createMockRequestHandlerExtra()
    );

    // Assert: Should handle duplicate name gracefully
    expect(result).toMatchSnapshot();
  });
});

// Partial client mocks stub only the method under test, so they cannot satisfy the
// full client type and are cast via `unknown`.
type ManagementClient = ReturnType<typeof UmbracoManagementClient.getClient>;

describe("create-document-blueprint-from-document - Location header handling", () => {
  setupTestEnvironment();

  const SOURCE_ID = "11111111-1111-1111-1111-111111111111";
  const BLUEPRINT_ID = "22222222-2222-2222-2222-222222222222";
  const REQUESTED_ID = "33333333-3333-3333-3333-333333333333";

  let clientSpy: jest.SpiedFunction<typeof UmbracoManagementClient.getClient>;

  const mockResponse = (response: { status: number; statusText?: string; headers?: Record<string, string>; data?: unknown }) => {
    clientSpy.mockReturnValue({
      postDocumentBlueprintFromDocument: jest.fn(async () => response),
    } as unknown as ManagementClient);
  };

  beforeEach(() => {
    clientSpy = jest.spyOn(UmbracoManagementClient, "getClient");
  });

  afterEach(() => {
    clientSpy.mockRestore();
  });

  it("returns the id parsed from the Location header", async () => {
    mockResponse({
      status: 201,
      headers: { location: `/umbraco/management/api/v1/document-blueprint/${BLUEPRINT_ID}` },
    });

    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      { id: undefined, name: "Blueprint", document: { id: SOURCE_ID } },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ id: BLUEPRINT_ID });
  });

  it("falls back to the caller-supplied id when there is no Location header", async () => {
    mockResponse({ status: 201, headers: {} });

    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      { id: REQUESTED_ID, name: "Blueprint", document: { id: SOURCE_ID } },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ id: REQUESTED_ID });
  });

  it("still succeeds, without an id, when neither a Location header nor a caller id is available", async () => {
    mockResponse({ status: 201, headers: {} });

    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      { id: undefined, name: "Blueprint", document: { id: SOURCE_ID } },
      createMockRequestHandlerExtra()
    );

    // An empty-string id would fail z.guid() output validation and report a
    // blueprint that was created as an error.
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({});
  });

  it("fills in the reason phrase when an error response has no body", async () => {
    mockResponse({ status: 500, statusText: "", data: undefined });

    const result = await CreateDocumentBlueprintFromDocumentTool.handler(
      { id: undefined, name: "Blueprint", document: { id: SOURCE_ID } },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBe(true);
    const body = JSON.parse((result.content[0] as { text: string }).text);
    expect(body).toEqual({ status: 500, title: "Internal Server Error" });
  });
});
