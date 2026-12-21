import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { createHash } from "node:crypto";
import { jest } from "@jest/globals";

// Mock the validate-file-path module to allow testing without config
jest.unstable_mockModule("../../post/helpers/validate-file-path.js", () => ({
  validateFilePath: jest.fn((filePath: string) => path.resolve(filePath))
}));

// Cloudflare Workers' unenv polyfill throws if fs.writeFileSync is called.
// Mirror that behaviour here so the url/base64 paths regress loudly if anyone
// reintroduces a temp-file write.
let writeFileSyncCalls = 0;
const realWriteFileSync = fs.writeFileSync;
jest.unstable_mockModule("fs", () => {
  const actual = jest.requireActual("fs") as typeof fs;
  return {
    ...actual,
    writeFileSync: ((...args: Parameters<typeof fs.writeFileSync>) => {
      writeFileSyncCalls++;
      return realWriteFileSync.apply(actual, args);
    }) as typeof fs.writeFileSync,
    default: actual,
  };
});

// Import the functions (after mocking)
const { createFilePayload, fetchMediaTypeId } = await import("../../post/helpers/media-upload-helpers.js");

type MediaTypeSearchClient = Parameters<typeof fetchMediaTypeId>[0];
type MediaTypeSearch = MediaTypeSearchClient["getItemMediaTypeSearch"];
type MediaTypeSearchResult = Awaited<ReturnType<MediaTypeSearch>>;

describe("media-upload-helpers", () => {
  beforeEach(() => {
    writeFileSyncCalls = 0;
  });

  describe("createFilePayload - file path source", () => {
    it("should create a ReadStream payload from a file path", async () => {
      const testContent = "test content";
      const testFileName = `test-${Date.now()}-${Math.random()}.txt`;
      const testFilePath = path.join(os.tmpdir(), testFileName);

      fs.writeFileSync(testFilePath, testContent);
      expect(fs.existsSync(testFilePath)).toBe(true);

      try {
        const { data, filename } = await createFilePayload(
          "filePath",
          testFilePath,
          undefined,
          undefined,
          testFileName
        );

        expect(data).toBeInstanceOf(fs.ReadStream);
        expect(filename).toBe(testFileName);

        // Close the stream we opened
        await new Promise<void>((resolve) => {
          (data as fs.ReadStream).on('close', () => resolve());
          (data as fs.ReadStream).close();
        });
      } finally {
        if (fs.existsSync(testFilePath)) {
          fs.unlinkSync(testFilePath);
        }
      }
    });
  });

  describe("createFilePayload - base64 source", () => {
    it("should return a Buffer payload from base64 data without touching the filesystem", async () => {
      const testBase64 = Buffer.from("test content").toString("base64");
      const fileName = "test-base64.txt";

      const { data, filename } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        testBase64,
        fileName
      );

      expect(Buffer.isBuffer(data)).toBe(true);
      expect((data as Buffer).toString()).toBe("test content");
      expect(filename).toBe("test-base64.txt");
      // Workers regression guard
      expect(writeFileSyncCalls).toBe(0);
    });

    it("should append an extension detected from magic bytes when missing", async () => {
      // Minimal PNG signature
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const testBase64 = png.toString("base64");

      const { filename } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        testBase64,
        "no-extension"
      );

      expect(filename).toMatch(/^no-extension\.(png|.+)$/);
    });

    it("rejects base64 payloads decoded above 10 KiB", async () => {
      // 11 KiB of bytes — comfortably over the cap. LLMs truncate ~MB
      // base64 silently; this guard stops that turning into a saved-but-
      // corrupt file in Umbraco.
      const tooBig = Buffer.alloc(11 * 1024, 0x41).toString("base64");

      await expect(
        createFilePayload("base64", undefined, undefined, tooBig, "too-big.bin"),
      ).rejects.toThrow(/base64 upload rejected.*sourceType="url"/);
    });

    it("accepts base64 payloads at exactly 10 KiB", async () => {
      const atLimit = Buffer.alloc(10 * 1024, 0x41).toString("base64");

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        atLimit,
        "at-limit.bin",
      );
      expect((data as Buffer).byteLength).toBe(10 * 1024);
    });

    describe("with byteLength/sha256 verification", () => {
      it("raises the ceiling and succeeds when sha256 (and byteLength) match a payload over 10 KiB", async () => {
        const bytes = Buffer.alloc(11 * 1024, 0x42);
        const base64 = bytes.toString("base64");
        const sha256 = createHash("sha256").update(bytes).digest("hex");

        const { data } = await createFilePayload(
          "base64",
          undefined,
          undefined,
          base64,
          "verified.bin",
          bytes.byteLength,
          sha256,
        );
        expect((data as Buffer).byteLength).toBe(bytes.byteLength);
      });

      it("accepts an upper-case sha256 (case-insensitive compare)", async () => {
        const bytes = Buffer.alloc(11 * 1024, 0x43);
        const base64 = bytes.toString("base64");
        const sha256 = createHash("sha256").update(bytes).digest("hex").toUpperCase();

        const { data } = await createFilePayload(
          "base64",
          undefined,
          undefined,
          base64,
          "verified-upper.bin",
          undefined,
          sha256,
        );
        expect((data as Buffer).byteLength).toBe(bytes.byteLength);
      });

      it("rejects a mismatched sha256 before upload, stating expected and actual digest", async () => {
        const bytes = Buffer.alloc(1024, 0x44);
        const base64 = bytes.toString("base64");
        const wrongDigest = "0".repeat(64);

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "bad-hash.bin", undefined, wrongDigest),
        ).rejects.toThrow(new RegExp(`sha256 mismatch.*expected ${wrongDigest}.*decoded payload hashes to [0-9a-f]{64}`, "s"));
      });

      it("rejects a mismatched byteLength before upload, stating expected and actual byte count", async () => {
        const bytes = Buffer.alloc(1024, 0x45);
        const base64 = bytes.toString("base64");

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "bad-length.bin", 2048),
        ).rejects.toThrow(/byteLength mismatch.*expected 2,048 bytes.*1,024 bytes/s);
      });

      it("still rejects an over-ceiling payload at the verified 5 MiB limit when sha256 is supplied", async () => {
        const tooBig = Buffer.alloc(5 * 1024 * 1024 + 1024, 0x46);
        const base64 = tooBig.toString("base64");
        const sha256 = createHash("sha256").update(tooBig).digest("hex");

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "too-big-verified.bin", undefined, sha256),
        ).rejects.toThrow(/base64 upload rejected.*limit is 5,242,880 bytes, even with a sha256/s);
      });

      it("keeps today's 10 KiB error unchanged when no checks are supplied, even over the limit", async () => {
        const tooBig = Buffer.alloc(11 * 1024, 0x47).toString("base64");

        await expect(
          createFilePayload("base64", undefined, undefined, tooBig, "too-big-plain.bin"),
        ).rejects.toThrow(/base64 upload rejected: decoded payload is ~[\d,]+ bytes \(limit is 10,240 bytes\)\. Use sourceType="url"/);
      });

      it("accepts a correct byteLength for line-wrapped base64 (checked against the decoded bytes)", async () => {
        const bytes = Buffer.alloc(2048, 0x4b);
        // MIME-style 76-char lines: the newlines inflate the string length, so a
        // pre-decode estimate would overshoot; Buffer.from skips them.
        const wrapped = bytes.toString("base64").replace(/(.{76})/g, "$1\n");

        const { data } = await createFilePayload(
          "base64",
          undefined,
          undefined,
          wrapped,
          "wrapped.bin",
          bytes.byteLength,
        );
        expect((data as Buffer).byteLength).toBe(bytes.byteLength);
      });

      it("does not raise the ceiling for byteLength alone (no sha256)", async () => {
        const bytes = Buffer.alloc(11 * 1024, 0x48);
        const base64 = bytes.toString("base64");

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "byte-length-only.bin", bytes.byteLength),
        ).rejects.toThrow(/base64 upload rejected: decoded payload is ~[\d,]+ bytes \(limit is 10,240 bytes\)\. Use sourceType="url"/);
      });

      it("rejects on a wrong sha256 even when the supplied byteLength matches", async () => {
        const bytes = Buffer.alloc(11 * 1024, 0x49);
        const base64 = bytes.toString("base64");
        const wrongDigest = "0".repeat(64);

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "right-length-wrong-hash.bin", bytes.byteLength, wrongDigest),
        ).rejects.toThrow(new RegExp(`sha256 mismatch.*expected ${wrongDigest}.*decoded payload hashes to [0-9a-f]{64}`, "s"));
      });

      it("rejects on a wrong byteLength even when the supplied sha256 matches, checking byteLength first", async () => {
        const bytes = Buffer.alloc(11 * 1024, 0x4a);
        const base64 = bytes.toString("base64");
        const sha256 = createHash("sha256").update(bytes).digest("hex");

        await expect(
          createFilePayload("base64", undefined, undefined, base64, "wrong-length-right-hash.bin", bytes.byteLength + 1, sha256),
        ).rejects.toThrow(new RegExp(`byteLength mismatch.*expected ${(bytes.byteLength + 1).toLocaleString()} bytes.*${bytes.byteLength.toLocaleString()} bytes`, "s"));
      });
    });
  });

  describe("createFilePayload - url source", () => {
    let originalFetch: typeof fetch;

    beforeEach(() => {
      originalFetch = global.fetch;
    });

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it("should return a Buffer payload from a URL without writing a temp file", async () => {
      const responseBytes = new TextEncoder().encode("hello world");
      global.fetch = (async () => new Response(responseBytes, {
        status: 200,
        headers: { "content-type": "text/plain" },
      })) as typeof fetch;

      const { data, filename } = await createFilePayload(
        "url",
        undefined,
        "https://example.com/file.txt",
        undefined,
        "downloaded.txt"
      );

      expect(Buffer.isBuffer(data)).toBe(true);
      expect((data as Buffer).toString()).toBe("hello world");
      expect(filename).toBe("downloaded.txt");
      // Workers regression guard
      expect(writeFileSyncCalls).toBe(0);
    });

    it("should infer the extension from the URL when fileName has none", async () => {
      global.fetch = (async () => new Response(new Uint8Array(), {
        status: 200,
        headers: { "content-type": "image/png" },
      })) as typeof fetch;

      const { filename } = await createFilePayload(
        "url",
        undefined,
        "https://example.com/avatar.png",
        undefined,
        "avatar"
      );

      expect(filename).toBe("avatar.png");
    });

    it("should fall back to a content-type derived extension", async () => {
      global.fetch = (async () => new Response(new Uint8Array(), {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })) as typeof fetch;

      const { filename } = await createFilePayload(
        "url",
        undefined,
        "https://example.com/no-extension",
        undefined,
        "photo"
      );

      // `mime-types` returns the canonical extension, which is `jpg` for image/jpeg.
      expect(filename).toBe("photo.jpg");
    });
  });

  describe("fetchMediaTypeId", () => {

    describe("custom media types", () => {
      it("should query API for custom media type", async () => {
        const customId = "custom-guid-12345";
        const mockFn = jest.fn<MediaTypeSearch>();
        mockFn.mockResolvedValue({
          items: [
            { name: "Custom Type", id: customId }
          ]
        } as MediaTypeSearchResult);
        const mockClient: MediaTypeSearchClient = {
          getItemMediaTypeSearch: mockFn
        };

        const resolved = await fetchMediaTypeId(mockClient, "Custom Type");

        expect(resolved).toEqual({ id: customId, name: "Custom Type" });
        expect(mockClient.getItemMediaTypeSearch).toHaveBeenCalledWith({ query: "Custom Type" });
      });

      it("should throw error for non-existent custom type", async () => {
        const mockFn = jest.fn<MediaTypeSearch>();
        mockFn.mockResolvedValue({
          items: [] as MediaTypeSearchResult["items"]
        } as MediaTypeSearchResult);
        const mockClient: MediaTypeSearchClient = {
          getItemMediaTypeSearch: mockFn
        };

        await expect(
          fetchMediaTypeId(mockClient, "NonExistent")
        ).rejects.toThrow("Media type 'NonExistent' not found");

        expect(mockClient.getItemMediaTypeSearch).toHaveBeenCalledWith({ query: "NonExistent" });
      });

      it("should handle custom type with case-insensitive search", async () => {
        const customId = "custom-guid-67890";
        const mockFn = jest.fn<MediaTypeSearch>();
        mockFn.mockResolvedValue({
          items: [
            { name: "My Custom Type", id: customId },
            { name: "Other Type", id: "other-id" }
          ]
        } as MediaTypeSearchResult);
        const mockClient: MediaTypeSearchClient = {
          getItemMediaTypeSearch: mockFn
        };

        const resolved = await fetchMediaTypeId(mockClient, "my custom type");

        expect(resolved).toEqual({ id: customId, name: "My Custom Type" });
        expect(mockClient.getItemMediaTypeSearch).toHaveBeenCalledWith({ query: "my custom type" });
      });
    });
  });

});
