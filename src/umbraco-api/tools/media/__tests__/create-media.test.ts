import CreateMediaTool, { createCreateMediaTool, createMediaOutputSchema } from "../post/create-media.js";
import { z } from "zod";
import { MediaTestHelper } from "./helpers/media-test-helper.js";
import { UmbracoManagementClient } from "@umb-management-client";
import { join } from "path";
import { readFileSync } from "fs";
import { EXAMPLE_IMAGE_PATH } from "@/constants/constants.js";
import {
  createMockRequestHandlerExtra,
  createSnapshotResult,
  setupTestEnvironment,
  validateErrorResult,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_IMAGE_NAME = "_Test Image Upload";
const TEST_FILE_NAME = "_Test File Upload";
const TEST_URL_IMAGE_NAME = "_Test URL Image Upload";
const TEST_FILE_INJECTED_NAME = "_Test Host File Injected";
const TEST_BASE64_IMAGE_NAME = "_Test Base64 Image Upload";
const TEST_BASE64_NO_EXT_NAME = "_Test Base64 No Extension";
const TEST_SEED_IMAGE_NAME = "_Test Seed Image (URL fixture)";
const TEST_BASE64_RAISED_NAME = "_Test Base64 Raised Limit.jpg";
const TEST_BASE64_DEFAULT_LIMIT_NAME = "_Test Base64 Default Limit.jpg";

const TEST_IMAGE_PATH = join(process.cwd(), EXAMPLE_IMAGE_PATH);
const TEST_PDF_PATH = join(process.cwd(), "/src/umbraco-api/tools/media/__tests__/test-files/example.pdf");
const TEST_BASE64_IMAGE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

// Resolved in beforeAll by seeding a media item and reading its URL back via
// the management API — keeps the URL/file tests self-contained instead of
// depending on a particular Umbraco demo-site media-folder state.
let testImageUrl: string;

type CreateMediaOutput = z.infer<typeof createMediaOutputSchema>;

// Handler args are the schema OUTPUT type, where optional fields are required-but-undefined.
const UNSET_OPTIONAL_INPUTS = {
  filePath: undefined,
  fileUrl: undefined,
  file: undefined,
  fileAsBase64: undefined,
  parentId: undefined,
};

describe("create-media", () => {
  setupTestEnvironment();

  beforeAll(async () => {
    await MediaTestHelper.cleanup(TEST_SEED_IMAGE_NAME);
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "filePath", name: TEST_SEED_IMAGE_NAME, mediaTypeName: "Image", filePath: TEST_IMAGE_PATH },
      createMockRequestHandlerExtra(),
    );
    const seedId = (result.structuredContent as CreateMediaOutput | undefined)?.id;
    if (!seedId) {
      throw new Error(`Failed to seed URL fixture: ${JSON.stringify(result.content)}`);
    }
    const urls = await UmbracoManagementClient.getClient().getMediaUrls({ id: [seedId] });
    const resolved = urls[0]?.urlInfos[0]?.url;
    if (!resolved) {
      throw new Error("Seeded media has no URL info — Umbraco didn't publish the file");
    }
    testImageUrl = resolved;
  });

  afterAll(async () => {
    await MediaTestHelper.cleanup(TEST_SEED_IMAGE_NAME);
  });

  afterEach(async () => {
    await MediaTestHelper.cleanup(TEST_IMAGE_NAME);
    await MediaTestHelper.cleanup(TEST_FILE_NAME);
    await MediaTestHelper.cleanup(TEST_URL_IMAGE_NAME);
    await MediaTestHelper.cleanup(TEST_FILE_INJECTED_NAME);
    await MediaTestHelper.cleanup(`${TEST_BASE64_IMAGE_NAME}.png`);
    await MediaTestHelper.cleanup(TEST_BASE64_NO_EXT_NAME);
    await MediaTestHelper.cleanup(TEST_BASE64_RAISED_NAME);
    await MediaTestHelper.cleanup(TEST_BASE64_DEFAULT_LIMIT_NAME);
  });

  it("should create image media", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "filePath", name: TEST_IMAGE_NAME, mediaTypeName: "Image", filePath: TEST_IMAGE_PATH },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    const found = await MediaTestHelper.findMedia(TEST_IMAGE_NAME);
    expect(found).toBeDefined();
    expect(MediaTestHelper.getNameFromItem(found!)).toBe(TEST_IMAGE_NAME);
  });

  it("should create file media", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "filePath", name: TEST_FILE_NAME, mediaTypeName: "File", filePath: TEST_PDF_PATH },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    const found = await MediaTestHelper.findMedia(TEST_FILE_NAME);
    expect(found).toBeDefined();
  });

  it("should handle non-existent file path", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "filePath", name: TEST_IMAGE_NAME, mediaTypeName: "Image", filePath: "/non/existent/file.jpg" },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(result.isError).toBe(true);
  });

  it("should handle invalid media type", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "filePath", name: TEST_IMAGE_NAME, mediaTypeName: "NonExistentMediaType", filePath: TEST_IMAGE_PATH },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(result.isError).toBe(true);
  });

  it("should create media from URL", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "url", name: TEST_URL_IMAGE_NAME, mediaTypeName: "Image", fileUrl: testImageUrl },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    const found = await MediaTestHelper.findMedia(TEST_URL_IMAGE_NAME);
    expect(found).toBeDefined();
  });

  // sourceType="file" is the host-injection path (openai/fileParams). The
  // connector ships a `{ download_url, file_id, ... }` object on `file`; the
  // handler must accept that shape and (in stdio/Jest) treat download_url like
  // a public URL. Integration coverage matters because the unified-tool
  // refactor (umbraco/Umbraco-CMS-MCP-Dev#228) relies on this dispatch.
  // Direct assertions (not snapshot) because the success path produces a
  // freshly-allocated media id we don't want to bake into a snapshot.
  it("should create media from a host-injected file object", async () => {
    const result = await CreateMediaTool.handler(
      {
        ...UNSET_OPTIONAL_INPUTS,
        sourceType: "file",
        name: TEST_FILE_INJECTED_NAME,
        mediaTypeName: "Image",
        file: {
          download_url: testImageUrl,
          file_id: "test-file-id-injected",
          mime_type: "image/jpeg",
          file_name: "example.jpg",
        },
      },
      createMockRequestHandlerExtra(),
    );
    expect(result.isError).toBeFalsy();
    expect((result.structuredContent as CreateMediaOutput | undefined)?.name).toBe(TEST_FILE_INJECTED_NAME);
    expect((result.structuredContent as CreateMediaOutput | undefined)?.id).toMatch(/^[a-f0-9-]{36}$/);
    const found = await MediaTestHelper.findMedia(TEST_FILE_INJECTED_NAME);
    expect(found).toBeDefined();
  });

  it("should error clearly when sourceType=file but the file object is missing", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "file", name: "_Test File Missing", mediaTypeName: "Image" },
      createMockRequestHandlerExtra(),
    );
    expect(result.isError).toBe(true);
    expect(validateErrorResult(result).detail).toMatch(/sourceType is 'file' but no file object was provided/);
  });

  it("should create media from base64", async () => {
    const result = await CreateMediaTool.handler(
      { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: `${TEST_BASE64_IMAGE_NAME}.png`, mediaTypeName: "Image", fileAsBase64: TEST_BASE64_IMAGE },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    const found = await MediaTestHelper.findMedia(`${TEST_BASE64_IMAGE_NAME}.png`);
    expect(found).toBeDefined();
  });

  describe("base64 upload ceiling (UMBRACO_BASE64_MAX_KB)", () => {
    // The example JPEG (~9 KiB) plus trailing padding, so the payload is over the
    // default 10 KiB ceiling. Uploaded as File so Umbraco stores the bytes as-is.
    const overDefaultBase64 = Buffer.concat([readFileSync(TEST_IMAGE_PATH), Buffer.alloc(4 * 1024)]).toString("base64");

    it("creates media from a payload over 10 KiB when the ceiling is raised", async () => {
      const raisedTool = createCreateMediaTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });

      const result = await raisedTool.handler(
        { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: TEST_BASE64_RAISED_NAME, mediaTypeName: "File", fileAsBase64: overDefaultBase64 },
        createMockRequestHandlerExtra(),
      );

      expect(result.isError).toBeFalsy();
      expect((result.structuredContent as CreateMediaOutput | undefined)?.name).toBe(TEST_BASE64_RAISED_NAME);
      const found = await MediaTestHelper.findMedia(TEST_BASE64_RAISED_NAME);
      expect(found).toBeTruthy();
    });

    it("rejects the same payload at the default 10 KiB ceiling without creating the media item", async () => {
      const result = await CreateMediaTool.handler(
        { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: TEST_BASE64_DEFAULT_LIMIT_NAME, mediaTypeName: "File", fileAsBase64: overDefaultBase64 },
        createMockRequestHandlerExtra(),
      );

      expect(result.isError).toBe(true);
      expect(validateErrorResult(result).detail).toMatch(/limit is 10,240 bytes/);
      const found = await MediaTestHelper.findMedia(TEST_BASE64_DEFAULT_LIMIT_NAME);
      expect(found).toBeFalsy();
    });

    it("quotes the configured ceiling in the tool and field descriptions", () => {
      const raisedTool = createCreateMediaTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });

      expect(raisedTool.description).toContain("≤64 KiB decoded");
      expect(CreateMediaTool.description).toContain("≤10 KiB decoded");
    });
  });

  describe("filename extension detection for base64", () => {
    it("should auto-detect PNG extension when creating media without extension", async () => {
      // 1x1 PNG image
      const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

      const result = await CreateMediaTool.handler(
        { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: TEST_BASE64_NO_EXT_NAME, mediaTypeName: "Image", fileAsBase64: pngBase64 },
        createMockRequestHandlerExtra()
      );

      expect(createSnapshotResult(result)).toMatchSnapshot();

      // The media should be created (extension auto-added internally for temp file)
      const found = await MediaTestHelper.findMedia(TEST_BASE64_NO_EXT_NAME);
      expect(found).toBeDefined();
      expect(MediaTestHelper.getNameFromItem(found!)).toBe(TEST_BASE64_NO_EXT_NAME);
    });

    it("should preserve extension when provided in base64 media creation", async () => {
      const testName = "_Test Base64 With Ext";
      const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

      const result = await CreateMediaTool.handler(
        { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: `${testName}.png`, mediaTypeName: "Image", fileAsBase64: pngBase64 },
        createMockRequestHandlerExtra()
      );

      expect(createSnapshotResult(result)).toMatchSnapshot();

      const found = await MediaTestHelper.findMedia(`${testName}.png`);
      expect(found).toBeDefined();
      expect(MediaTestHelper.getNameFromItem(found!)).toBe(`${testName}.png`);

      // Cleanup
      await MediaTestHelper.cleanup(`${testName}.png`);
    });

    it("should auto-detect JPEG extension for base64 media", async () => {
      const testName = "_Test Base64 JPEG No Ext";
      // Minimal JPEG (just headers)
      const jpegBase64 = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]).toString('base64');

      const result = await CreateMediaTool.handler(
        { ...UNSET_OPTIONAL_INPUTS, sourceType: "base64", name: testName, mediaTypeName: "Image", fileAsBase64: jpegBase64 },
        createMockRequestHandlerExtra()
      );

      expect(createSnapshotResult(result)).toMatchSnapshot();

      const found = await MediaTestHelper.findMedia(testName);
      expect(found).toBeDefined();

      // Cleanup
      await MediaTestHelper.cleanup(testName);
    });
  });
});
