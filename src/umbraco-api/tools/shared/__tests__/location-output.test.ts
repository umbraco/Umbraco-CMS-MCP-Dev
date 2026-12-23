import { jest } from "@jest/globals";
import { UmbracoManagementClient } from "@umb-management-client";
import { setupTestEnvironment } from "@umbraco-cms/mcp-server-sdk/testing";
import { executeCreateApiCallWithId, executeRenameApiCallWithPath } from "../location-output.js";

type ManagementClient = ReturnType<typeof UmbracoManagementClient.getClient>;

const API = "http://localhost:56472/umbraco/management/api/v1";
// Not RFC 4122 compliant, as Umbraco keys can be
const CREATED_ID = "42d9a83d-5d30-5407-d6d2-be57b1161476";
const REQUESTED_ID = "33333333-3333-3333-3333-333333333333";

describe("location-output", () => {
  setupTestEnvironment();

  let clientSpy: jest.SpiedFunction<typeof UmbracoManagementClient.getClient>;

  beforeEach(() => {
    clientSpy = jest.spyOn(UmbracoManagementClient, "getClient").mockReturnValue({} as ManagementClient);
  });

  afterEach(() => {
    clientSpy.mockRestore();
  });

  const respond = (headers: Record<string, string>) => async () => ({ status: 201, headers });

  describe("executeCreateApiCallWithId", () => {
    it.each(["location", "Location"])("returns the id from the %s header", async (header) => {
      const result = await executeCreateApiCallWithId(
        respond({ [header]: `${API}/element/folder/${CREATED_ID}` }),
        REQUESTED_ID
      );
      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toEqual({ id: CREATED_ID });
    });

    it("falls back to the requested id without a Location header", async () => {
      const result = await executeCreateApiCallWithId(respond({}), REQUESTED_ID);
      expect(result.structuredContent).toEqual({ id: REQUESTED_ID });
    });

    it("still succeeds, without an id, when the id is unknown", async () => {
      const result = await executeCreateApiCallWithId(respond({}), null);
      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toEqual({});
    });
  });

  describe("executeRenameApiCallWithPath", () => {
    it("returns the decoded path from the Location header", async () => {
      const result = await executeRenameApiCallWithPath(
        respond({ location: `${API}/script/%2Fscript%2Fnew%20name.js` })
      );
      expect(result.structuredContent).toEqual({ path: "/script/new name.js" });
    });

    it("still succeeds, without a path, when there is no Location header", async () => {
      const result = await executeRenameApiCallWithPath(respond({}));
      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toEqual({});
    });

    it("still succeeds, without a path, when the Location header is malformed", async () => {
      const result = await executeRenameApiCallWithPath(respond({ location: `${API}/script/%zz` }));
      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toEqual({});
    });
  });

  it.each([executeCreateApiCallWithId, executeRenameApiCallWithPath])(
    "throws a UmbracoApiError with the problem details (%p)",
    async (execute) => {
      await expect(
        execute(async () => ({ status: 404, headers: {}, data: { title: "Not found" } }))
      ).rejects.toMatchObject({
        name: "UmbracoApiError",
        problemDetails: { status: 404, title: "Not found" },
      });
    }
  );
});
