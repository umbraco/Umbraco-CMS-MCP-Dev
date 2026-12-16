import GetItemUserTool from "../get/get-item-user.js";
import { UserBuilder } from "./helpers/user-builder.js";
import { getItemUserQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_USER_NAME = "_Test User Item";
const TEST_USER_EMAIL = `test-user-item-${Math.floor(Math.random() * 10000)}@example.com`;

describe("get-item-user", () => {
  setupTestEnvironment();
  let userBuilder: UserBuilder;

  afterEach(async () => {
    if (userBuilder) {
      await userBuilder.cleanup();
      userBuilder = undefined!;
    }
  });

  it("should get user items with default parameters", async () => {
    // Arrange
    userBuilder = new UserBuilder()
      .withName(TEST_USER_NAME)
      .withUserName(TEST_USER_EMAIL)
      .withEmail(TEST_USER_EMAIL);

    await userBuilder.create();

    // Act
    const params = { id: undefined, ...getItemUserQueryParams.parse({}) };
    const result = await GetItemUserTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();

    // Verify expected structure - tool returns { items: [...] }
    const data = validateToolResponse(GetItemUserTool, result);
    expect(Array.isArray(data.items)).toBe(true);
    const items = data.items;

    // Should contain user items
    if (items.length > 0) {
      expect(items[0]).toHaveProperty("id");
      expect(items[0]).toHaveProperty("name");
      expect(typeof items[0].id).toBe("string");
      expect(typeof items[0].name).toBe("string");
    }
  });

  it("should filter user items by IDs", async () => {
    // Arrange
    userBuilder = new UserBuilder()
      .withName(TEST_USER_NAME)
      .withUserName(TEST_USER_EMAIL)
      .withEmail(TEST_USER_EMAIL);

    await userBuilder.create();
    const userId = userBuilder.getId();

    // Act
    const params = { id: undefined, ...getItemUserQueryParams.parse({
      id: [userId]
    }) };
    const result = await GetItemUserTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const data = validateToolResponse(GetItemUserTool, result);
    expect(Array.isArray(data.items)).toBe(true);
    const items = data.items;

    // Should find the specific user
    const foundUser = items.find((user) => user.id === userId);
    expect(foundUser).toBeDefined();
    expect(foundUser?.name).toBe(TEST_USER_NAME);
  });

  it("should return empty array for non-existent user IDs", async () => {
    // Act
    const params = { id: undefined, ...getItemUserQueryParams.parse({
      id: ["00000000-0000-0000-0000-000000000000"]
    }) };
    const result = await GetItemUserTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const data = validateToolResponse(GetItemUserTool, result);
    expect(Array.isArray(data.items)).toBe(true);
    expect(data.items).toHaveLength(0);
  });
});
