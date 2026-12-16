import FindUserTool from "../get/find-user.js";
import { UserBuilder } from "./helpers/user-builder.js";
import { getFilterUserQueryParams } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateToolResponse,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_USER_NAME = "_Test User Find";
const TEST_USER_EMAIL = `test-user-find-${Math.floor(Math.random() * 10000)}@example.com`;

describe("find-user", () => {
  setupTestEnvironment();
  let userBuilder: UserBuilder;

  afterEach(async () => {
    if (userBuilder) {
      await userBuilder.cleanup();
      userBuilder = undefined!;
    }
  });

  it("should find user by name", async () => {
    // Arrange
    userBuilder = new UserBuilder()
      .withName(TEST_USER_NAME)
      .withUserName(TEST_USER_EMAIL)
      .withEmail(TEST_USER_EMAIL);

    await userBuilder.create();

    // Act
    const params = {
      orderBy: undefined,
      orderDirection: undefined,
      userGroupIds: undefined,
      userStates: undefined,
      userKinds: undefined,
      filter: undefined,
      ...getFilterUserQueryParams.parse({
      filter: TEST_USER_NAME,
    }) };
    const result = await FindUserTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();

    // Verify expected structure
    const parsed = validateToolResponse(FindUserTool, result);
    expect(parsed).toHaveProperty("items");
    expect(parsed).toHaveProperty("total");
    expect(Array.isArray(parsed.items)).toBe(true);

    // Should find our created user
    const foundUser = parsed.items.find((user) => user.name === TEST_USER_NAME);
    expect(foundUser).toBeDefined();
  });

  it("should return empty results for non-existent user", async () => {
    // Act
    const params = {
      orderBy: undefined,
      orderDirection: undefined,
      userGroupIds: undefined,
      userStates: undefined,
      userKinds: undefined,
      filter: undefined,
      ...getFilterUserQueryParams.parse({
      filter: "NonExistentUser123",
    }) };
    const result = await FindUserTool.handler(params, createMockRequestHandlerExtra());

    // Assert
    const normalizedResult = createSnapshotResult(result);
    expect(normalizedResult).toMatchSnapshot();
  });
});
