import CreateMediaMultipleTool, { createCreateMediaMultipleTool, createMediaMultipleOutputSchema } from "../post/create-media-multiple.js";
import CreateMediaTool, { createMediaOutputSchema } from "../post/create-media.js";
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

type ToolInputShape = {
  sourceType: z.ZodEnum;
  files: z.ZodArray<z.ZodObject<Record<string, z.ZodTypeAny>>>;
};

const TEST_BATCH_IMAGE_1 = "_Test Batch Image 1";
const TEST_BATCH_IMAGE_2 = "_Test Batch Image 2";
const TEST_BATCH_FILE_1 = "_Test Batch File 1";
const TEST_MIXED_IMAGE = "_Test Mixed Image";
const TEST_MIXED_FILE = "_Test Mixed File";
const TEST_URL_BATCH_IMAGE_1 = "_Test URL Batch Image 1";
const TEST_URL_BATCH_IMAGE_2 = "_Test URL Batch Image 2";
const TEST_FILE_BATCH_IMAGE_1 = "_Test File Batch Image 1";
const TEST_FILE_BATCH_IMAGE_2 = "_Test File Batch Image 2";
const TEST_SEED_IMAGE_NAME = "_Test Seed Image (URL fixture, multiple)";
const TEST_BASE64_BATCH_1 = "_Test Base64 Batch 1.png";
const TEST_BASE64_BATCH_2 = "_Test Base64 Batch 2.png";
const TEST_BASE64_PER_FILE_OK = "_Test Base64 Per-File OK.jpg";
const TEST_BASE64_PER_FILE_OVER = "_Test Base64 Per-File Over.jpg";
const TEST_BASE64_MIXED_OVER = "_Test Base64 Mixed Over.jpg";

const TEST_IMAGE_PATH = join(process.cwd(), EXAMPLE_IMAGE_PATH);
const TEST_PDF_PATH = join(process.cwd(), "/src/umbraco-api/tools/media/__tests__/test-files/example.pdf");
const TEST_BASE64_IMAGE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

// See create-media.test.ts for the rationale: seed the URL fixture instead of
// hardcoding a media path that depends on a specific Umbraco DB state.
let testImageUrl: string;

type CreateMediaOutput = z.infer<typeof createMediaOutputSchema>;
type CreateMediaMultipleOutput = z.infer<typeof createMediaMultipleOutputSchema>;

describe("create-media-multiple", () => {
  setupTestEnvironment();

  beforeAll(async () => {
    await MediaTestHelper.cleanup(TEST_SEED_IMAGE_NAME);
    const result = await CreateMediaTool.handler(
      { sourceType: "filePath", name: TEST_SEED_IMAGE_NAME, mediaTypeName: "Image", filePath: TEST_IMAGE_PATH, fileUrl: undefined, file: undefined, fileAsBase64: undefined, parentId: undefined },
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
    await MediaTestHelper.cleanup(TEST_BATCH_IMAGE_1);
    await MediaTestHelper.cleanup(TEST_BATCH_IMAGE_2);
    await MediaTestHelper.cleanup(TEST_BATCH_FILE_1);
    await MediaTestHelper.cleanup(TEST_MIXED_IMAGE);
    await MediaTestHelper.cleanup(TEST_MIXED_FILE);
    await MediaTestHelper.cleanup(TEST_URL_BATCH_IMAGE_1);
    await MediaTestHelper.cleanup(TEST_URL_BATCH_IMAGE_2);
    await MediaTestHelper.cleanup(TEST_FILE_BATCH_IMAGE_1);
    await MediaTestHelper.cleanup(TEST_FILE_BATCH_IMAGE_2);
    await MediaTestHelper.cleanup(TEST_BASE64_BATCH_1);
    await MediaTestHelper.cleanup(TEST_BASE64_BATCH_2);
    await MediaTestHelper.cleanup(TEST_BASE64_PER_FILE_OK);
    await MediaTestHelper.cleanup(TEST_BASE64_PER_FILE_OVER);
    await MediaTestHelper.cleanup(TEST_BASE64_MIXED_OVER);
  });

  it("should create multiple images in batch", async () => {
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "filePath", parentId: undefined, files: [
        { name: TEST_BATCH_IMAGE_1, filePath: TEST_IMAGE_PATH, mediaTypeName: "Image" },
        { name: TEST_BATCH_IMAGE_2, filePath: TEST_IMAGE_PATH, mediaTypeName: "Image" },
      ]},
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(await MediaTestHelper.findMedia(TEST_BATCH_IMAGE_1)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_BATCH_IMAGE_2)).toBeDefined();
  });

  it("should create multiple files with mixed media types", async () => {
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "filePath", parentId: undefined, files: [
        { name: TEST_MIXED_IMAGE, filePath: TEST_IMAGE_PATH, mediaTypeName: "Image" },
        { name: TEST_MIXED_FILE, filePath: TEST_PDF_PATH, mediaTypeName: "File" },
      ]},
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(await MediaTestHelper.findMedia(TEST_MIXED_IMAGE)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_MIXED_FILE)).toBeDefined();
  });

  it("should use default File media type when not specified", async () => {
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "filePath", parentId: undefined, files: [{ name: TEST_BATCH_FILE_1, filePath: TEST_PDF_PATH }]},
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(await MediaTestHelper.findMedia(TEST_BATCH_FILE_1)).toBeDefined();
  });

  it("should handle batch size limit validation", async () => {
    const files = Array.from({ length: 21 }, (_, i) => ({
      name: `_Test Batch ${i}`, filePath: TEST_IMAGE_PATH, mediaTypeName: "Image",
    }));
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "filePath", parentId: undefined, files },
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(result.isError).toBe(true);
  });

  it("should continue processing on individual file errors", async () => {
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "filePath", parentId: undefined, files: [
        { name: TEST_BATCH_IMAGE_1, filePath: TEST_IMAGE_PATH, mediaTypeName: "Image" },
        { name: TEST_BATCH_IMAGE_2, filePath: "/non/existent/file.jpg", mediaTypeName: "Image" },
      ]},
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(await MediaTestHelper.findMedia(TEST_BATCH_IMAGE_1)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_BATCH_IMAGE_2)).toBeUndefined();
  });

  it("should create multiple media from URLs", async () => {
    const result = await CreateMediaMultipleTool.handler(
      { sourceType: "url", parentId: undefined, files: [
        { name: TEST_URL_BATCH_IMAGE_1, fileUrl: testImageUrl, mediaTypeName: "Image" },
        { name: TEST_URL_BATCH_IMAGE_2, fileUrl: testImageUrl, mediaTypeName: "Image" },
      ]},
      createMockRequestHandlerExtra()
    );
    expect(createSnapshotResult(result)).toMatchSnapshot();
    expect(await MediaTestHelper.findMedia(TEST_URL_BATCH_IMAGE_1)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_URL_BATCH_IMAGE_2)).toBeDefined();
  });

  // sourceType="file" is ChatGPT's host-injection path (openai/fileParams).
  // Each entry carries a `file` object that the connector populates with
  // { download_url, file_id, ... }. In stdio/Jest the download_url is used
  // exactly like a public URL — this covers issue umbraco/Umbraco-CMS-MCP-Dev#227.
  // Direct assertions (not snapshot) because results carry freshly-allocated
  // media ids that would churn the snapshot every run.
  it("should create multiple media from host-injected file objects", async () => {
    const result = await CreateMediaMultipleTool.handler(
      {
        sourceType: "file",
        parentId: undefined,
        files: [
          {
            name: TEST_FILE_BATCH_IMAGE_1,
            file: { download_url: testImageUrl, file_id: "test-1", mime_type: "image/jpeg" },
            mediaTypeName: "Image",
          },
          {
            name: TEST_FILE_BATCH_IMAGE_2,
            file: { download_url: testImageUrl, file_id: "test-2", mime_type: "image/jpeg" },
            mediaTypeName: "Image",
          },
        ],
      },
      createMockRequestHandlerExtra(),
    );
    const sc = result.structuredContent as CreateMediaMultipleOutput;
    expect(sc?.summary).toBe("Processed 2 files: 2 succeeded, 0 failed");
    expect(sc?.results).toHaveLength(2);
    expect(sc.results[0]).toMatchObject({ success: true, name: TEST_FILE_BATCH_IMAGE_1 });
    expect(sc.results[1]).toMatchObject({ success: true, name: TEST_FILE_BATCH_IMAGE_2 });
    expect(await MediaTestHelper.findMedia(TEST_FILE_BATCH_IMAGE_1)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_FILE_BATCH_IMAGE_2)).toBeDefined();
  });

  it("should report a clear per-entry error when sourceType=file but file is missing", async () => {
    const result = await CreateMediaMultipleTool.handler(
      {
        sourceType: "file",
        parentId: undefined,
        files: [
          {
            name: TEST_FILE_BATCH_IMAGE_1,
            file: { download_url: testImageUrl, file_id: "test-1", mime_type: "image/jpeg" },
            mediaTypeName: "Image",
          },
          { name: TEST_FILE_BATCH_IMAGE_2, mediaTypeName: "Image" },
        ],
      },
      createMockRequestHandlerExtra(),
    );
    // The good entry should succeed; the missing-file entry should fail
    // without preventing the batch from completing (continue-on-error).
    const sc = result.structuredContent as CreateMediaMultipleOutput;
    expect(sc?.summary).toBe("Processed 2 files: 1 succeeded, 1 failed");
    expect(sc.results[0]).toMatchObject({ success: true, name: TEST_FILE_BATCH_IMAGE_1 });
    expect(sc.results[1]).toMatchObject({
      success: false,
      name: TEST_FILE_BATCH_IMAGE_2,
    });
    expect(sc.results[1].error).toMatch(/sourceType is 'file' but no file object/);
    expect(await MediaTestHelper.findMedia(TEST_FILE_BATCH_IMAGE_1)).toBeDefined();
    expect(await MediaTestHelper.findMedia(TEST_FILE_BATCH_IMAGE_2)).toBeUndefined();
  });

  describe("base64 support (UMBRACO_BASE64_MAX_KB)", () => {
    it("has no base64 source at the default limit (schema and description unchanged)", () => {
      const shape = CreateMediaMultipleTool.inputSchema as unknown as ToolInputShape;
      expect(shape.sourceType.options).not.toContain("base64");
      expect(Object.keys(shape.files.element.shape)).not.toContain("fileAsBase64");
      expect(CreateMediaMultipleTool.description).toContain("Note: base64 is not supported for batch uploads due to token usage.");
      expect(shape.sourceType.description).toContain("Base64 is not supported for batch uploads due to token usage");
    });

    it("offers a base64 source, capped per-file and for the batch, once the limit is raised", () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });
      const shape = raisedTool.inputSchema as unknown as ToolInputShape;

      expect(shape.sourceType.options).toContain("base64");
      expect(Object.keys(shape.files.element.shape)).toContain("fileAsBase64");
      expect(shape.sourceType.description).toContain("≤64 KiB decoded");
      expect(raisedTool.description).toContain("64 KiB");
      expect(raisedTool.description).not.toContain("Base64 is not supported for batch uploads");
    });

    it("uploads a small base64 batch when the limit is raised", async () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });

      const result = await raisedTool.handler(
        {
          sourceType: "base64",
          parentId: undefined,
          files: [
            { name: TEST_BASE64_BATCH_1, mediaTypeName: "Image", fileAsBase64: TEST_BASE64_IMAGE },
            { name: TEST_BASE64_BATCH_2, mediaTypeName: "Image", fileAsBase64: TEST_BASE64_IMAGE },
          ],
        },
        createMockRequestHandlerExtra(),
      );

      const sc = result.structuredContent as CreateMediaMultipleOutput;
      expect(sc?.summary).toBe("Processed 2 files: 2 succeeded, 0 failed");
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_1)).toBeDefined();
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_2)).toBeDefined();
    });

    it("fails only the entry that is over the per-file limit, continuing the rest of the batch", async () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });
      // ~9 KiB example JPEG plus padding puts this single file over 64 KiB on its own.
      const overPerFileBase64 = Buffer.concat([readFileSync(TEST_IMAGE_PATH), Buffer.alloc(64 * 1024)]).toString("base64");

      const result = await raisedTool.handler(
        {
          sourceType: "base64",
          parentId: undefined,
          files: [
            { name: TEST_BASE64_PER_FILE_OK, mediaTypeName: "File", fileAsBase64: TEST_BASE64_IMAGE },
            { name: TEST_BASE64_PER_FILE_OVER, mediaTypeName: "File", fileAsBase64: overPerFileBase64 },
          ],
        },
        createMockRequestHandlerExtra(),
      );

      const sc = result.structuredContent as CreateMediaMultipleOutput;
      expect(sc?.summary).toBe("Processed 2 files: 1 succeeded, 1 failed");
      expect(sc.results[0]).toMatchObject({ success: true, name: TEST_BASE64_PER_FILE_OK });
      expect(sc.results[1]).toMatchObject({ success: false, name: TEST_BASE64_PER_FILE_OVER });
      expect(sc.results[1].error).toMatch(/limit is 65,536 bytes/);
      expect(await MediaTestHelper.findMedia(TEST_BASE64_PER_FILE_OK)).toBeDefined();
      expect(await MediaTestHelper.findMedia(TEST_BASE64_PER_FILE_OVER)).toBeUndefined();
    });

    it("rejects the whole batch before uploading anything when the combined decoded size is over the batch-wide cap", async () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });
      // Two files, each individually within the 64 KiB per-file limit, whose
      // combined decoded size (~80 KiB) is over the batch-wide cap (also 64 KiB).
      const perFileWithinLimit = Buffer.alloc(40 * 1024).toString("base64");

      const result = await raisedTool.handler(
        {
          sourceType: "base64",
          parentId: undefined,
          files: [
            { name: TEST_BASE64_BATCH_1, mediaTypeName: "File", fileAsBase64: perFileWithinLimit },
            { name: TEST_BASE64_BATCH_2, mediaTypeName: "File", fileAsBase64: perFileWithinLimit },
          ],
        },
        createMockRequestHandlerExtra(),
      );

      expect(result.isError).toBe(true);
      expect(validateErrorResult(result).detail).toMatch(/batch-wide cap of 65,536 bytes/);
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_1)).toBeFalsy();
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_2)).toBeFalsy();
    });

    it("rejects the whole batch on the combined cap even when one entry is also over its own per-file limit", async () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });
      // One entry already over its own 64 KiB limit — excluded from the
      // combined-size sum (it would fail its own check regardless) — plus two
      // entries individually within the limit whose sum alone (~80 KiB) still
      // exceeds the 64 KiB batch-wide cap.
      const overOwnLimit = Buffer.concat([readFileSync(TEST_IMAGE_PATH), Buffer.alloc(64 * 1024)]).toString("base64");
      const withinOwnLimit = Buffer.alloc(40 * 1024).toString("base64");

      const result = await raisedTool.handler(
        {
          sourceType: "base64",
          parentId: undefined,
          files: [
            { name: TEST_BASE64_MIXED_OVER, mediaTypeName: "File", fileAsBase64: overOwnLimit },
            { name: TEST_BASE64_BATCH_1, mediaTypeName: "File", fileAsBase64: withinOwnLimit },
            { name: TEST_BASE64_BATCH_2, mediaTypeName: "File", fileAsBase64: withinOwnLimit },
          ],
        },
        createMockRequestHandlerExtra(),
      );

      expect(result.isError).toBe(true);
      expect(validateErrorResult(result).detail).toMatch(/batch-wide cap of 65,536 bytes/);
      expect(await MediaTestHelper.findMedia(TEST_BASE64_MIXED_OVER)).toBeFalsy();
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_1)).toBeFalsy();
      expect(await MediaTestHelper.findMedia(TEST_BASE64_BATCH_2)).toBeFalsy();
    });

    it("offers base64 without filePath when the host disallows local file uploads", () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: false, base64MaxBytes: 64 * 1024 });
      const shape = raisedTool.inputSchema as unknown as ToolInputShape;

      expect(shape.sourceType.options).toEqual(["url", "file", "base64"]);
      expect(Object.keys(shape.files.element.shape)).toContain("fileAsBase64");
      expect(raisedTool.description).not.toContain("filePath");
    });

    it("rejects a fileAsBase64 value far longer than the configured limit could ever decode to", () => {
      const raisedTool = createCreateMediaMultipleTool({ allowFilePath: true, base64MaxBytes: 64 * 1024 });
      const shape = raisedTool.inputSchema as unknown as ToolInputShape;
      const fileAsBase64Schema = shape.files.element.shape.fileAsBase64 as unknown as {
        unwrap(): { maxLength: number | null };
      };

      // 64 KiB decoded needs at most ceil(65536/3)*4 = 87,382 base64 characters;
      // this is an order of magnitude more, so it must be rejected by schema
      // validation (the max() bound) and never reach the handler's own checks.
      const maxLength = fileAsBase64Schema.unwrap().maxLength;
      expect(maxLength).not.toBeNull();
      expect(maxLength as number).toBeLessThan(1_000_000);
    });
  });
});
