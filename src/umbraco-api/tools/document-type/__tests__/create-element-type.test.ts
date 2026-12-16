import CreateElementTypeTool from "../post/create-element-type.js";
import { DocumentTypeTestHelper } from "./helpers/document-type-test-helper.js";
import { v4 as uuidv4 } from "uuid";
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

const TEST_ELEMENT_NAME = "_Test ElementType Created";
const EXISTING_ELEMENT_NAME = "_Existing ElementType";

// Handler args are the schema's output type, where optional keys are required-but-undefined
// and defaulted keys are required. The handler re-parses its input, so allowedInLibrary: false
// is the same value the schema default would produce.
const UNSET_OPTIONAL_ARGS = {
  description: undefined,
  allowedInLibrary: false,
};

describe("create-element-type", () => {
  setupTestEnvironment();

  afterEach(async () => {
    // Clean up any test element types
    await DocumentTypeTestHelper.cleanup(TEST_ELEMENT_NAME);
    await DocumentTypeTestHelper.cleanup(EXISTING_ELEMENT_NAME);
  });

  it("should create an element type", async () => {
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ""),
      icon: "icon-document",
      compositions: [],
      properties: [],
    };

    // Create the element type
    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());

    // Extract ID for normalization
    const responseData = validateToolResponse(CreateElementTypeTool, result);
    const elementTypeId = responseData.id;

    // Verify the handler response using snapshot
    expect(responseData.message).toBe("Element type created successfully");
    expect(createSnapshotResult(result, elementTypeId)).toMatchSnapshot();

    // Verify the created item exists and matches expected values
    const item = await DocumentTypeTestHelper.findDocumentType(
      TEST_ELEMENT_NAME
    );
    expect(item).toBeDefined();
    expect(normalizeObject(item!)).toMatchSnapshot();
  });

  it("should handle existing element type", async () => {
    const elementModel = {
      name: EXISTING_ELEMENT_NAME,
      alias: EXISTING_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ""),
      icon: "icon-document",
      compositions: [],
      properties: [],
    };

    // First create the element type
    const rsp = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());

    // Try to create it again
    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());

    // Verify the error response using snapshot
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });

  it("should create an element type with properties", async () => {
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ""),
      icon: "icon-document",
      description: "Test element type with properties",
      compositions: [],
      properties: [
        {
          name: "Test Property",
          alias: "testProperty",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          group: "General",
        },
      ],
    };

    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());

    // Extract ID for normalization
    const responseData = validateToolResponse(CreateElementTypeTool, result);
    const elementTypeId = responseData.id;

    // Verify the handler response using snapshot
    expect(responseData.message).toBe("Element type created successfully");
    expect(createSnapshotResult(result, elementTypeId)).toMatchSnapshot();

    const item = await DocumentTypeTestHelper.findDocumentType(
      TEST_ELEMENT_NAME
    );
    expect(item).toBeDefined();
    expect(normalizeObject(item!)).toMatchSnapshot();
  });

  it("should apply description, mandatory and sortOrder on properties", async () => {
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ""),
      icon: "icon-document",
      compositions: [],
      properties: [
        {
          name: "Property A",
          alias: "propertyA",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          description: "Property A description",
          mandatory: true,
          sortOrder: 5,
        },
        {
          name: "Property B",
          alias: "propertyB",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          description: "Property B description",
          mandatory: false,
        },
      ],
    };

    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateElementTypeTool, result);

    const fullElementType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    const propertyA = fullElementType.properties.find(p => p.alias === "propertyA");
    const propertyB = fullElementType.properties.find(p => p.alias === "propertyB");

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
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ""),
      icon: "icon-document",
      compositions: [],
      properties: [
        {
          name: "Property A",
          alias: "propertyA",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          sortOrder: 0,
        },
        {
          name: "Property B",
          alias: "propertyB",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          // No explicit sortOrder - naively defaulting to its array index (1) would
          // be fine here, but must not collide once Property C also claims 1.
        },
        {
          name: "Property C",
          alias: "propertyC",
          dataTypeId: TextString_DATA_TYPE_ID,
          tab: "Content",
          sortOrder: 1,
        },
      ],
    };

    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());
    const responseData = validateToolResponse(CreateElementTypeTool, result);

    const fullElementType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);
    const propertyA = fullElementType.properties.find(p => p.alias === "propertyA");
    const propertyB = fullElementType.properties.find(p => p.alias === "propertyB");
    const propertyC = fullElementType.properties.find(p => p.alias === "propertyC");

    // Explicit sortOrder values are always honored as-is...
    expect(propertyA!.sortOrder).toBe(0);
    expect(propertyC!.sortOrder).toBe(1);
    // ...and the defaulted property is pushed past both, instead of colliding with C.
    expect(propertyB!.sortOrder).toBe(2);

    const sortOrders = [propertyA!.sortOrder, propertyB!.sortOrder, propertyC!.sortOrder];
    expect(new Set(sortOrders).size).toBe(sortOrders.length);
  });

  it("should reject property without tab or group", async () => {
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      compositions: [],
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
    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());
    expect(result.isError).toBe(true);
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });

  it("should create separate groups for same group name in different tabs", async () => {
    const elementModel = {
      name: TEST_ELEMENT_NAME,
      alias: TEST_ELEMENT_NAME.toLowerCase().replace(/\s+/g, ''),
      icon: "icon-document",
      compositions: [],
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

    const result = await CreateElementTypeTool.handler({ ...UNSET_OPTIONAL_ARGS, ...elementModel }, createMockRequestHandlerExtra());

    const responseData = validateToolResponse(CreateElementTypeTool, result);
    const fullElementType = await DocumentTypeTestHelper.getFullDocumentType(responseData.id);

    // Should have 2 tabs
    const tabs = fullElementType.containers.filter(c => c.type === "Tab");
    expect(tabs).toHaveLength(2);

    // Should have 2 separate "Settings" groups
    const groups = fullElementType.containers.filter(c => c.type === "Group" && c.name === "Settings");
    expect(groups).toHaveLength(2);

    // Each group should be parented to different tab
    expect(groups[0].parent?.id).not.toBe(groups[1].parent?.id);

    // Properties should reference different groups
    expect(fullElementType.properties[0].container?.id).not.toBe(fullElementType.properties[1].container?.id);

    // Verify with snapshot
    const normalized = DocumentTypeTestHelper.normaliseFullDocumentType(fullElementType);
    expect(normalized).toMatchSnapshot();
  });
});
