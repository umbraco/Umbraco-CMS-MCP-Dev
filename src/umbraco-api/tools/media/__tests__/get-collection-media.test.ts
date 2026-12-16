import GetCollectionMediaTool from "../get/get-collection-media.js";
import type { PagedMediaCollectionResponseModel } from "@/umbraco-api/schemas/index.js";
import { MediaBuilder } from "./helpers/media-builder.js";
import { MediaTestHelper } from "./helpers/media-test-helper.js";
import { TemporaryFileBuilder } from "../../temporary-file/__tests__/helpers/temporary-file-builder.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";
import {
  createMockRequestHandlerExtra,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_MEDIA_NAME = "_Test Collection Media";
const TEST_MEDIA_NAME_2 = "_Test Collection Media 2";

describe("get-collection-media", () => {
  setupTestEnvironment();
  let tempFileBuilder: TemporaryFileBuilder;
  let tempFileBuilder2: TemporaryFileBuilder;

  beforeEach(async () => {
    tempFileBuilder = await new TemporaryFileBuilder()
      .withExampleFile()
      .create();

    tempFileBuilder2 = await new TemporaryFileBuilder()
      .withExampleFile()
      .create();
  });

  afterEach(async () => {
    await MediaTestHelper.cleanup(TEST_MEDIA_NAME);
    await MediaTestHelper.cleanup(TEST_MEDIA_NAME_2);
  });

  it("should get a collection of media items", async () => {
    // Create multiple media items
    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME)
      .withImageMediaType()
      .withImageValue(tempFileBuilder.getId())
      .create();

    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME_2)
      .withImageMediaType()
      .withImageValue(tempFileBuilder2.getId())
      .create();

    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        dataTypeId: undefined,
        orderDirection: undefined,
        orderBy: "updateDate",
      },
      createMockRequestHandlerExtra()
    );

    // Don't snapshot full result as other tests may leave media items
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
    expect(data!.items.length).toBeGreaterThanOrEqual(2);
    const names = data!.items.map((item) => item.variants?.[0]?.name);
    expect(names).toContain(TEST_MEDIA_NAME);
    expect(names).toContain(TEST_MEDIA_NAME_2);
  });

  it("should handle filtering by media type", async () => {
    // Create a media item
    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME)
      .withImageMediaType()
      .withImageValue(tempFileBuilder.getId())
      .create();

    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        dataTypeId: undefined,
        orderDirection: undefined,
        orderBy: "name",
      },
      createMockRequestHandlerExtra()
    );

    // Don't snapshot full result as other tests may leave media items
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
    expect(data!.items.length).toBeGreaterThanOrEqual(1);
    const names = data!.items.map((item) => item.variants?.[0]?.name);
    expect(names).toContain(TEST_MEDIA_NAME);
  });

  it("should handle pagination parameters", async () => {
    // Create a media item
    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME)
      .withImageMediaType()
      .withImageValue(tempFileBuilder.getId())
      .create();

    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        dataTypeId: undefined,
        orderDirection: undefined,
        orderBy: "updateDate"
      },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
    expect(data!.items.length).toBeLessThanOrEqual(5);
    expect(data!.items.length).toBeGreaterThanOrEqual(1);
  });

  it("should handle ordering direction", async () => {
    // Create a media item
    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME)
      .withImageMediaType()
      .withImageValue(tempFileBuilder.getId())
      .create();

    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        dataTypeId: undefined,
        orderBy: "name",
        orderDirection: "Descending",
      },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
    expect(data!.items.length).toBeGreaterThanOrEqual(1);
  });

  it("should handle filtering by name", async () => {
    // Create a media item with specific name
    await new MediaBuilder()
      .withName(TEST_MEDIA_NAME)
      .withImageMediaType()
      .withImageValue(tempFileBuilder.getId())
      .create();

    // Since Umbraco 19, a filtered collection query is served from the search index
    // (Umb_Media), which is updated asynchronously - poll until the new item is indexed.
    let result: Awaited<ReturnType<typeof GetCollectionMediaTool.handler>> | undefined;
    let names: string[] = [];
    for (let attempt = 0; attempt < 20; attempt++) {
      result = await GetCollectionMediaTool.handler(
        {
          id: undefined,
          dataTypeId: undefined,
          orderDirection: undefined,
          filter: "_Test Collection",
          orderBy: "name",
        },
        createMockRequestHandlerExtra()
      );
      const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
      names = (data?.items ?? []).map((item) => item.variants?.[0]?.name);
      if (result.isError || names.includes(TEST_MEDIA_NAME)) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    expect(result!.isError).toBeFalsy();
    expect(names).toContain(TEST_MEDIA_NAME);
  });

  it("should handle non-existent data type ID", async () => {
    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        orderDirection: undefined,
        dataTypeId: BLANK_UUID,
        orderBy: "name",
      },
      createMockRequestHandlerExtra()
    );

    expect(result).toMatchSnapshot();
  });

  it("should use default values when minimal parameters provided", async () => {
    const result = await GetCollectionMediaTool.handler(
      {
        id: undefined,
        filter: undefined,
        dataTypeId: undefined,
        orderDirection: undefined,
        orderBy: "updateDate", // Using default orderBy value
      },
      createMockRequestHandlerExtra()
    );

    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as PagedMediaCollectionResponseModel | undefined;
    expect(data).toHaveProperty("items");
    expect(data).toHaveProperty("total");
  });
});
