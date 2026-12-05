import ValidateDocumentUpdateTool from "../put/validate-document-update.js";
import { DocumentBuilder } from "./helpers/document-builder.js";
import { DocumentTestHelper } from "./helpers/document-test-helper.js";
import { DocumentTypeBuilder } from "../../document-type/__tests__/helpers/document-type-builder.js";
import { DocumentTypeTestHelper } from "../../document-type/__tests__/helpers/document-type-test-helper.js";
import { BLANK_UUID, TextString_DATA_TYPE_ID } from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  normalizeErrorResponse,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_DOCTYPE_NAME = "_Test ValidateDocumentUpdate DocType";
const TEST_DOCUMENT_NAME = "_Test ValidateDocumentUpdate";

describe("validate-document-update", () => {
  setupTestEnvironment();

  let docTypeId: string;
  let documentId: string;
  let documentName: string;

  beforeAll(async () => {
    const docTypeBuilder = await new DocumentTypeBuilder()
      .withName(TEST_DOCTYPE_NAME)
      .allowAsRoot(true)
      .withProperty("title", "Title", TextString_DATA_TYPE_ID, {
        mandatory: true,
        mandatoryMessage: "Title is required",
      })
      .create();
    docTypeId = docTypeBuilder.getId();

    const documentBuilder = await new DocumentBuilder()
      .withName(TEST_DOCUMENT_NAME)
      .withDocumentType(docTypeId)
      .withValue("title", "Initial Title")
      .create();
    const item = documentBuilder.getCreatedItem();
    documentId = item.id;
    documentName = DocumentTestHelper.getNameFromItem(item) || TEST_DOCUMENT_NAME;
  });

  afterAll(async () => {
    await DocumentTestHelper.cleanup(TEST_DOCUMENT_NAME);
    await DocumentTypeTestHelper.cleanup(TEST_DOCTYPE_NAME);
  });

  it("should validate a valid document update", async () => {
    const result = await ValidateDocumentUpdateTool.handler(
      {
        id: documentId,
        data: {
          values: [
            { alias: "title", value: "Updated Title", culture: null, segment: null },
          ],
          variants: [{ name: documentName, culture: null, segment: null }],
          template: null,
        },
      } as any,
      createMockRequestHandlerExtra()
    );
    expect(result).toMatchSnapshot();
  });

  it("should return validation problem details when a mandatory property is missing", async () => {
    const result = await ValidateDocumentUpdateTool.handler(
      {
        id: documentId,
        data: {
          values: [],
          variants: [{ name: documentName, culture: null, segment: null }],
          template: null,
        },
      } as any,
      createMockRequestHandlerExtra()
    );
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });

  it("should handle non-existent document", async () => {
    const result = await ValidateDocumentUpdateTool.handler(
      {
        id: BLANK_UUID,
        data: {
          values: [],
          variants: [{ name: TEST_DOCUMENT_NAME, culture: null, segment: null }],
          template: null,
        },
      } as any,
      createMockRequestHandlerExtra()
    );
    expect(result.isError).toBe(true);
  });
});
