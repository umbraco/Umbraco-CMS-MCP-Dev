import CreateDocumentTypeTool from "../post/create-document-type.js";
import { DocumentTypeTestHelper } from "./helpers/document-type-test-helper.js";
import type { CreateDocumentTypeModel } from "../post/create-document-type.js";
import { DocumentTypeFolderBuilder } from "./helpers/document-type-folder-builder.js";
import type { DocumentTypeTreeItemResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  TextString_DATA_TYPE_ID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  normalizeErrorResponse,
  normalizeObject,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_DOCTYPE_NAME = "_Test DocumentType Created";
const EXISTING_DOCTYPE_NAME = "_Existing DocumentType";
const TEST_FOLDER_NAME = "_Test Folder DocumentType";
const TEST_DOCTYPE_WITH_PARENT_NAME = "_Test DocumentType With Parent";

// Handler args are the schema's output type, where optional keys are required-but-undefined.
const UNSET_OPTIONAL_ARGS = {
  description: undefined,
  parentId: undefined,
  collection: undefined,
  variesByCulture: undefined,
  variesBySegment: undefined,
};

describe("create-document-type", () => {
  setupTestEnvironment();

  afterEach(async () => {
    // Clean up any test document types
    await DocumentTypeTestHelper.cleanup(TEST_DOCTYPE_NAME);
    await DocumentTypeTestHelper.cleanup(EXISTING_DOCTYPE_NAME);
    await DocumentTypeTestHelper.cleanup(TEST_FOLDER_NAME);
    await DocumentTypeTestHelper.cleanup(TEST_DOCTYPE_WITH_PARENT_NAME);
  });

  it("should create a document type", async () => {
    // Create document type model using builder
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: []
    };

    // Create the document type
    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    // Extract ID for normalization
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);
    const documentTypeId = responseData.id;

    // Verify the handler response using snapshot
    expect(responseData.message).toBe("Document type created successfully");
    expect(createSnapshotResult(result, documentTypeId)).toMatchSnapshot();

    // Verify the created item exists and matches expected values
    const item = await DocumentTypeTestHelper.findDocumentType(TEST_DOCTYPE_NAME);
    expect(item).toBeDefined();
    expect(normalizeObject(item!)).toMatchSnapshot();
  });

  it("should handle existing document type", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: EXISTING_DOCTYPE_NAME,
      alias: EXISTING_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: []
    };

    // First create the document type
    await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    // Try to create it again
    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    // Verify the error response using snapshot
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });

  it("should create a document type with properties", async () => {
    // Create a more complex document type with properties
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Property 1",
          alias: "property1",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Tab 1",
          group: "Group 1"
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    // Extract ID for normalization
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);
    const documentTypeId = responseData.id;

    // Verify the handler response using snapshot
    expect(responseData.message).toBe("Document type created successfully");
    expect(createSnapshotResult(result, documentTypeId)).toMatchSnapshot();

    const item = await DocumentTypeTestHelper.findDocumentType(TEST_DOCTYPE_NAME);
    expect(item).toBeDefined();
    expect(normalizeObject(item!)).toMatchSnapshot();
  });

  it("should apply description, mandatory and sortOrder on properties", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Property A",
          alias: "propertyA",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          description: "Property A description",
          mandatory: true,
          sortOrder: 5
        },
        {
          name: "Property B",
          alias: "propertyB",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          description: "Property B description",
          mandatory: false
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);

    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    const propertyA = fullDocType.properties.find(p => p.alias === "propertyA");
    const propertyB = fullDocType.properties.find(p => p.alias === "propertyB");

    expect(propertyA).toBeDefined();
    expect(propertyA!.description).toBe("Property A description");
    expect(propertyA!.validation.mandatory).toBe(true);
    expect(propertyA!.sortOrder).toBe(5);

    expect(propertyB).toBeDefined();
    expect(propertyB!.description).toBe("Property B description");
    expect(propertyB!.validation.mandatory).toBe(false);
    // No explicit sortOrder supplied for Property B - falls back to the first
    // position not already claimed by another property's explicit sortOrder (5)
    expect(propertyB!.sortOrder).toBe(0);
  });

  it("should avoid sortOrder collisions between explicit and defaulted properties", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Property A",
          alias: "propertyA",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          sortOrder: 0
        },
        {
          name: "Property B",
          alias: "propertyB",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content"
          // No explicit sortOrder - naively defaulting to its array index (1) would
          // be fine here, but must not collide once Property C also claims 1.
        },
        {
          name: "Property C",
          alias: "propertyC",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          sortOrder: 1
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);

    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    const propertyA = fullDocType.properties.find(p => p.alias === "propertyA");
    const propertyB = fullDocType.properties.find(p => p.alias === "propertyB");
    const propertyC = fullDocType.properties.find(p => p.alias === "propertyC");

    // Explicit sortOrder values are always honored as-is...
    expect(propertyA!.sortOrder).toBe(0);
    expect(propertyC!.sortOrder).toBe(1);
    // ...and the defaulted property is pushed past both, instead of colliding with C.
    expect(propertyB!.sortOrder).toBe(2);

    const sortOrders = [propertyA!.sortOrder, propertyB!.sortOrder, propertyC!.sortOrder];
    expect(new Set(sortOrders).size).toBe(sortOrders.length);
  });

  it("should create a document type with parent folder", async () => {
    // Arrange: Create parent folder
    const folderBuilder = await new DocumentTypeFolderBuilder(TEST_FOLDER_NAME)
      .create();

    // Arrange: Create document type with flattened parentId for tool
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_WITH_PARENT_NAME,
      alias: TEST_DOCTYPE_WITH_PARENT_NAME.toLowerCase().replace(/\s+/g, ''),
      description: "Test document type in folder",
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [],
      parentId: folderBuilder.getId()  // Flattened parent ID
    };

    // Act: Create the document type
    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    // Extract ID for normalization
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);
    const documentTypeId = responseData.id;

    // Assert: Verify response
    expect(createSnapshotResult(result, documentTypeId)).toMatchSnapshot();

    // Assert: Verify the created item exists with correct parent
    const item = await DocumentTypeTestHelper.findDocumentType(TEST_DOCTYPE_WITH_PARENT_NAME);
    expect(item).toBeDefined();
    expect(item!.parent!.id).toBe(folderBuilder.getId());

    // Normalize both the item ID and parent ID for snapshot
    const normalizedItem = normalizeObject(item!) as DocumentTypeTreeItemResponseModel;
    if (normalizedItem.parent) {
      normalizedItem.parent.id = "00000000-0000-0000-0000-000000000000";
    }
    expect(normalizedItem).toMatchSnapshot();
  });

  it("should reject property without tab or group", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Bad Property",
          alias: "badProperty",
          dataTypeId: TextString_DATA_TYPE_ID,
          // Missing both tab and group - type-valid, rejected by the schema's runtime refine
        }
      ]
    };

    // The zod schema validation should fail and return an error result
    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    expect(result.isError).toBe(true);
  });

  it("should create separate groups for same group name in different tabs", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Prop1",
          alias: "prop1",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Tab1",
          group: "Settings"
        },
        {
          name: "Prop2",
          alias: "prop2",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Tab2",
          group: "Settings"
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());

    const responseData = validateToolResponse(CreateDocumentTypeTool, result);
    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);

    // Should have 2 tabs
    const tabs = fullDocType.containers.filter(c => c.type === "Tab");
    expect(tabs).toHaveLength(2);

    // Should have 2 separate "Settings" groups
    const groups = fullDocType.containers.filter(c => c.type === "Group" && c.name === "Settings");
    expect(groups).toHaveLength(2);

    // Each group should be parented to different tab
    expect(groups[0].parent?.id).not.toBe(groups[1].parent?.id);

    // Properties should reference different groups
    expect(fullDocType.properties[0].container?.id).not.toBe(fullDocType.properties[1].container?.id);

    // Verify with snapshot
    const normalized = DocumentTypeTestHelper.normaliseFullDocumentType(fullDocType);
    expect(normalized).toMatchSnapshot();
  });

  it("should default variesByCulture and variesBySegment to false when not specified", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      properties: [
        {
          name: "Property 1",
          alias: "property1",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content"
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);

    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    expect(fullDocType.variesByCulture).toBe(false);
    expect(fullDocType.variesBySegment).toBe(false);
    expect(fullDocType.properties[0].variesByCulture).toBe(false);
    expect(fullDocType.properties[0].variesBySegment).toBe(false);
  });

  it("should create a segment-varying document type with a segment-varying property", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      variesByCulture: false,
      variesBySegment: true,
      properties: [
        {
          name: "Segment Property",
          alias: "segmentProperty",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          variesBySegment: true
        },
        {
          name: "Invariant Property",
          alias: "invariantProperty",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content"
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);

    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    expect(fullDocType.variesBySegment).toBe(true);
    expect(fullDocType.variesByCulture).toBe(false);

    const segmentProperty = fullDocType.properties.find(p => p.alias === "segmentProperty");
    const invariantProperty = fullDocType.properties.find(p => p.alias === "invariantProperty");
    expect(segmentProperty!.variesBySegment).toBe(true);
    expect(segmentProperty!.variesByCulture).toBe(false);
    expect(invariantProperty!.variesBySegment).toBe(false);
  });

  it("should create a culture-varying document type with a culture-varying property", async () => {
    const docTypeModel: CreateDocumentTypeModel = {
      name: TEST_DOCTYPE_NAME,
      alias: TEST_DOCTYPE_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      allowedAsRoot: false,
      compositions: [],
      allowedDocumentTypes: [],
      variesByCulture: true,
      variesBySegment: false,
      properties: [
        {
          name: "Culture Property",
          alias: "cultureProperty",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          variesByCulture: true
        }
      ]
    };

    const result = await CreateDocumentTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...docTypeModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateDocumentTypeTool, result);

    const fullDocType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    expect(fullDocType.variesByCulture).toBe(true);
    expect(fullDocType.variesBySegment).toBe(false);

    const cultureProperty = fullDocType.properties.find(p => p.alias === "cultureProperty");
    expect(cultureProperty!.variesByCulture).toBe(true);
    expect(cultureProperty!.variesBySegment).toBe(false);
  });

});