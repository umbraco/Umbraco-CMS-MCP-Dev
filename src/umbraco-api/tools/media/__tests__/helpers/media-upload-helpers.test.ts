import * as fs from "fs";
import * as path from "path";
import * as os from "os";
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

    it("accepts a payload over 10 KiB when the ceiling is raised (UMBRACO_BASE64_MAX_KB)", async () => {
      const bytes = Buffer.alloc(11 * 1024, 0x41);

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        bytes.toString("base64"),
        "raised-limit.bin",
        64 * 1024,
      );
      expect((data as Buffer).byteLength).toBe(bytes.byteLength);
    });

    it("rejects a payload above a raised ceiling, quoting that ceiling", async () => {
      const tooBig = Buffer.alloc(65 * 1024, 0x41).toString("base64");

      await expect(
        createFilePayload("base64", undefined, undefined, tooBig, "over-raised.bin", 64 * 1024),
      ).rejects.toThrow(/base64 upload rejected: decoded payload is ~[\d,]+ bytes \(limit is 65,536 bytes\)/);
    });

    it("accepts line-wrapped (MIME-style) base64 just under the limit", async () => {
      // Decoded size is comfortably under the 10 KiB (10,240-byte) default
      // limit, but line-wrapping at 76 chars inflates the raw string enough
      // that the old whitespace-counting estimate pushed it over.
      const bytes = Buffer.alloc(10200, 0x41);
      const raw = bytes.toString("base64");
      const wrapped = (raw.match(/.{1,76}/g) ?? []).join("\n") + "\n";

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        wrapped,
        "wrapped.bin",
      );
      expect((data as Buffer).byteLength).toBe(bytes.byteLength);
      expect((data as Buffer).equals(bytes)).toBe(true);
    });

    it("strips a data: URL prefix and decodes to the exact original bytes", async () => {
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const dataUrl = `data:image/png;base64,${png.toString("base64")}`;

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        dataUrl,
        "from-data-url.png",
      );

      expect(Buffer.isBuffer(data)).toBe(true);
      expect((data as Buffer).equals(png)).toBe(true);
    });

    it("rejects a data: string that isn't a base64 data URL", async () => {
      await expect(
        createFilePayload("base64", undefined, undefined, "data:text/plain,not-base64", "bad.txt"),
      ).rejects.toThrow(/data:<mime>;base64,/);
    });

    it("strips a data: URL prefix even with leading whitespace before it", async () => {
      // A leading newline/space before "data:" must not defeat the prefix
      // check — otherwise it's silently whitespace-stripped into a literal
      // "data:...;base64," string and decoded as misaligned garbage bytes,
      // the exact corruption this helper exists to prevent.
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const dataUrl = `\n  data:image/png;base64,${png.toString("base64")}`;

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        dataUrl,
        "leading-ws-data-url.png",
      );

      expect(Buffer.isBuffer(data)).toBe(true);
      expect((data as Buffer).equals(png)).toBe(true);
    });

    it("strips a data: URL prefix whose mime type carries extra ;-separated parameters", async () => {
      // A `charset` (or other) parameter before `;base64,` is still a valid
      // data: URL shape — only the mime type itself is ignored.
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const dataUrl = `data:image/png;charset=utf-8;base64,${png.toString("base64")}`;

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        dataUrl,
        "multi-param-data-url.png",
      );

      expect(Buffer.isBuffer(data)).toBe(true);
      expect((data as Buffer).equals(png)).toBe(true);
    });

    it("accepts line-wrapped base64 with trailing whitespace after padding, just under the limit", async () => {
      // Length not divisible by 3, so the base64 encoding ends in "="
      // padding — trailing whitespace after that padding breaks a naive
      // endsWith("=") check unless whitespace is stripped first.
      const bytes = Buffer.alloc(10199, 0x42);
      const raw = bytes.toString("base64");
      expect(raw.endsWith("=")).toBe(true); // sanity: this payload actually has padding
      const wrapped = (raw.match(/.{1,76}/g) ?? []).join("\n") + "\n";

      const { data } = await createFilePayload(
        "base64",
        undefined,
        undefined,
        wrapped,
        "padded-wrapped.bin",
      );
      expect((data as Buffer).byteLength).toBe(bytes.byteLength);
      expect((data as Buffer).equals(bytes)).toBe(true);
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
