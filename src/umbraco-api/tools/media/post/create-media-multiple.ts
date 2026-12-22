import { UmbracoManagementClient } from "@umb-management-client";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import {
  normaliseAndEstimateBase64Size,
  getMediaTypeWarning,
  uploadMediaFile,
  type MediaUploadResult,
} from "./helpers/media-upload-helpers.js";
import { DEFAULT_BASE64_MAX_BYTES } from "../../../runtime-context.js";
import { buildSourceTypeSection } from "./helpers/source-type-helpers.js";
import {
  isStreamingUploadAvailable,
  streamingUploadFromUrl,
} from "./helpers/streaming-upload.js";
import {
  type ToolDefinition,
  createToolResult,
  createToolResultError,
  MEDIA_TYPE_ARTICLE,
  MEDIA_TYPE_AUDIO,
  MEDIA_TYPE_FILE,
  MEDIA_TYPE_IMAGE,
  MEDIA_TYPE_VECTOR_GRAPHICS,
  MEDIA_TYPE_VIDEO,
  withStandardDecorators,
} from "@umbraco-cms/mcp-server-sdk";

export const createMediaMultipleOutputSchema = z.object({
  summary: z.string(),
  results: z.array(z.object({
    success: z.boolean(),
    name: z.string(),
    id: z.string().guid().optional(),
    error: z.string().optional(),
    /** Set only when the site lacks the requested media type and another was used (e.g. Video → File). */
    warning: z.string().optional(),
  }))
});

interface UploadResult {
  success: boolean;
  name: string;
  id?: string;
  error?: string;
  warning?: string;
}

function toSuccessResult(upload: MediaUploadResult): UploadResult {
  const warning = getMediaTypeWarning(upload);
  return { success: true, name: upload.name, id: upload.id, ...(warning ? { warning } : {}) };
}

// Marked `[raw]` so withInputSanitization passes the host-injected object
// through verbatim — the wire format is ChatGPT's contract.
const fileObjectSchema = z.object({
  download_url: z.string().describe("Temporary URL the host provides to fetch the file bytes"),
  file_id: z.string().describe("Persistent file identifier from the host"),
  mime_type: z.string().optional().describe("MIME type if the host knows it"),
  file_name: z.string().optional().describe("Original file name if the host knows it"),
});

/** Wall-clock vs Worker subrequest budget. CF Workers cap subrequests at 50
 *  per invocation; at 2 subrequests per slot (source download + Umbraco
 *  upload) this leaves comfortable headroom. */
const UPLOAD_CONCURRENCY = 4;

const MAX_BATCH_SIZE = 20;

/** Runs an async producer over `items` with up to `concurrency` in flight,
 *  preserving input order in the returned results array. */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  producer: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  async function worker(): Promise<void> {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) return;
      results[current] = await producer(items[current], current);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export function createCreateMediaMultipleTool(options: { allowFilePath: boolean; base64MaxBytes?: number }) {
  const base64MaxBytes = options.base64MaxBytes ?? DEFAULT_BASE64_MAX_BYTES;
  // Only offer base64 once a deployment has explicitly raised the ceiling
  // above the model-typed-by-hand default — at the default limit the schema
  // must stay exactly as it was (no base64 source), so a model isn't invited
  // to put several base64 files in one call.
  const base64Enabled = base64MaxBytes > DEFAULT_BASE64_MAX_BYTES;
  const base64Kib = base64MaxBytes / 1024;
  // Generous ceiling on the base64 *string* itself (base64 expands bytes by
  // 4/3, plus slack for a data: URL prefix or line-wrapping whitespace), so
  // an oversized entry is rejected by schema validation before the handler
  // — and its normalise/estimate cost — ever runs, however many entries a
  // batch carries.
  const maxBase64Length = Math.ceil((base64MaxBytes / 3) * 4 * 1.5) + 100;

  const sourceTypeValues = options.allowFilePath
    ? (base64Enabled ? (["filePath", "url", "file", "base64"] as const) : (["filePath", "url", "file"] as const))
    : (base64Enabled ? (["url", "file", "base64"] as const) : (["url", "file"] as const));

  const filePathPrefix = options.allowFilePath ? "'filePath' for local files (most efficient, Node stdio only), " : "";
  const sourceTypeDescription = base64Enabled
    ? `Media source type: ${filePathPrefix}'url' for public direct-download URLs (streamed), ` +
      `'file' for host-injected attachments — the connector populates each entry's 'file' object automatically when the user attached or generated files in this chat. ` +
      `'base64' for TINY inline payloads only — each file must be ≤${base64Kib} KiB decoded, and the batch's combined decoded size is also capped at ${base64Kib} KiB.`
    : `Media source type: ${filePathPrefix}'url' for public direct-download URLs (streamed), ` +
      `'file' for host-injected attachments — the connector populates each entry's 'file' object automatically when the user attached or generated files in this chat. ` +
      "Base64 is not supported for batch uploads due to token usage — use single-file create-media for tiny inline payloads.";

  // Built via a plain object (not z.object(...).extend(...)) so the field is
  // genuinely absent from the schema at the default limit, not merely
  // undocumented — an LLM reading the raw JSON schema must not see it either.
  const fileEntryShape = {
    name: z.string().describe("The name of the media item"),
    filePath: z.string().optional().describe("Absolute path to the file (required if sourceType is 'filePath')"),
    fileUrl: z.string().url().optional().describe("[raw] Public direct-download URL (required if sourceType is 'url'). Drive / Dropbox share links must be converted to their direct-download equivalent first — see the create-media tool description for the format. Streamed, so multi-MB files round-trip without timing out."),
    file: fileObjectSchema.optional().describe("[raw] Host-injected file reference (required if sourceType is 'file'). ChatGPT's connector populates this per entry automatically when files are attached."),
    mediaTypeName: z.string().optional().describe(`Optional override: '${MEDIA_TYPE_IMAGE}', '${MEDIA_TYPE_ARTICLE}', '${MEDIA_TYPE_AUDIO}', '${MEDIA_TYPE_VIDEO}', '${MEDIA_TYPE_VECTOR_GRAPHICS}', '${MEDIA_TYPE_FILE}', or custom media type name. If not specified, defaults to '${MEDIA_TYPE_FILE}'`),
    ...(base64Enabled
      ? {
          fileAsBase64: z.string().max(maxBase64Length).optional().describe(
            `Base64-encoded file data (required per-entry if sourceType is 'base64'). Each file's decoded payload must be ≤${base64Kib} KiB; the batch's combined decoded size is also capped at ${base64Kib} KiB and is checked before anything is decoded. A file over its own limit fails only that entry; a batch over the combined cap is rejected as a whole.`
          ),
        }
      : {}),
  };
  // The cast is required, not decorative: `base64Enabled` is a plain runtime
  // boolean (not a literal type), so TypeScript can't infer a usable type for
  // a key spread in conditionally — without it, `fileAsBase64` would infer as
  // `unknown` everywhere it's read below. It only widens the *static* type;
  // the runtime object `z.object(fileEntryShape)` builds is unaffected (the
  // field is genuinely absent at the default limit — see the schema tests),
  // and every real read is guarded by `model.sourceType === "base64"` plus an
  // explicit `!file.fileAsBase64` check before use.
  const fileEntrySchema = z.object(fileEntryShape) as z.ZodObject<
    typeof fileEntryShape & { fileAsBase64: z.ZodOptional<z.ZodString> }
  >;

  const schema = z.object({
    sourceType: z.enum(sourceTypeValues).describe(sourceTypeDescription),
    files: z.array(fileEntrySchema).max(MAX_BATCH_SIZE).describe(`Array of files to upload (maximum ${MAX_BATCH_SIZE} files per batch)`),
    parentId: z.guid().optional().describe("Parent folder ID (defaults to root)"),
  });

  type Params = z.infer<typeof schema>;
  type FileEntry = Params["files"][number];

  const filePathSection = buildSourceTypeSection(options.allowFilePath, [
    'url - Stream from any public direct-download URL (Drive / Dropbox / etc.).',
    "file - Stream a host-attached file. The connector injects { download_url, file_id, ... } per entry automatically when the user attached or generated files in this chat — prefer this over 'url' for chat-bound files.",
    ...(base64Enabled
      ? [`base64 - ONLY for tiny inline payloads; each file and the batch's combined decoded size are both capped at ${base64Kib} KiB.`]
      : []),
  ]);

  const tool = {
    name: "create-media-multiple",
    description: `Batch upload multiple media files to Umbraco (maximum ${MAX_BATCH_SIZE} files per batch).

  Use this — not several separate create-media calls — when the user attached or generated multiple files in this chat (sourceType="file"), or has a list of public URLs to upload (sourceType="url"). ChatGPT's connector populates each entry's 'file' field automatically.

  Source Types:
${filePathSection}

  ${base64Enabled
    ? `Note: base64 is TINY-inline-payload only — each file and the batch's combined decoded size are both capped at ${base64Kib} KiB.`
    : "Note: base64 is not supported for batch uploads due to token usage."}

  The tool processes up to ${UPLOAD_CONCURRENCY} uploads in parallel and returns detailed results for each file in input order. If some files fail, others continue processing (continue-on-error strategy).`,
    inputSchema: schema.shape,
    outputSchema: createMediaMultipleOutputSchema.shape,
    slices: ['create'],
    _meta: { "openai/fileParams": ["files"] },
    handler: (async (model: Params) => {
      if (model.files.length > MAX_BATCH_SIZE) {
        return createToolResultError({
          detail: `Batch upload limited to ${MAX_BATCH_SIZE} files per call. You provided ${model.files.length} files. Please split into multiple batches.`
        });
      }

      // Batch-wide cap on base64, checked before decoding anything: without it
      // a full batch of near-the-limit files could together exceed the host's
      // memory budget even though every file is individually within bounds.
      // Entries already over their own per-file limit are excluded from this
      // sum — they fail their own check below (continue-on-error), same as any
      // other per-entry failure; only files that would otherwise succeed count
      // toward the combined cap.
      if (model.sourceType === "base64") {
        let combinedWithinLimitBytes = 0;
        for (const file of model.files) {
          if (!file.fileAsBase64) continue;
          let estimatedBytes: number;
          try {
            ({ estimatedBytes } = normaliseAndEstimateBase64Size(file.fileAsBase64));
          } catch (error) {
            // Expected cause: a malformed `data:` URL prefix (see
            // normaliseBase64) — this entry fails identically, and visibly,
            // in its own per-entry upload below (continue-on-error), so
            // excluding it from the sum here never hides it. Logged so a
            // future change to the shared helper's error behaviour can't
            // silently get absorbed into "contributes 0 bytes".
            console.warn(
              `Skipping entry "${file.name}" from the batch-size pre-check: ${(error as Error).message}`
            );
            continue;
          }
          if (estimatedBytes <= base64MaxBytes) {
            combinedWithinLimitBytes += estimatedBytes;
          }
        }
        if (combinedWithinLimitBytes > base64MaxBytes) {
          return createToolResultError({
            detail: `Batch rejected: the combined decoded size of this batch's files that are within their own per-file limit is ~${combinedWithinLimitBytes.toLocaleString()} bytes, over the batch-wide cap of ${base64MaxBytes.toLocaleString()} bytes. Split the batch into smaller calls, or use sourceType="url"/"file" for larger files.`,
          });
        }
      }

      const client = UmbracoManagementClient.getClient();
      const streamingAvailable = isStreamingUploadAvailable();

      const results = await mapWithConcurrency<FileEntry, UploadResult>(
        model.files,
        UPLOAD_CONCURRENCY,
        async (file) => {
          try {
            const mediaTypeName = file.mediaTypeName || MEDIA_TYPE_FILE;

            // Host-injected file: resolve to its download_url and stream when
            // we're in hosted mode. Stdio/Jest falls through to the buffered
            // url path below, using the same download_url.
            let effectiveSourceType: "filePath" | "url" | "base64";
            let effectiveFileUrl = file.fileUrl;
            if (model.sourceType === "file") {
              if (!file.file?.download_url) {
                return {
                  success: false,
                  name: file.name,
                  error:
                    "sourceType is 'file' but no file object was provided for this entry. The host connector should inject this automatically when a file is attached.",
                };
              }
              effectiveSourceType = "url";
              effectiveFileUrl = file.file.download_url;
            } else if (model.sourceType === "base64") {
              if (!file.fileAsBase64) {
                return {
                  success: false,
                  name: file.name,
                  error: "sourceType is 'base64' but no fileAsBase64 value was provided for this entry.",
                };
              }
              effectiveSourceType = "base64";
            } else {
              effectiveSourceType = model.sourceType;
            }

            if (effectiveSourceType === "url" && streamingAvailable) {
              if (!effectiveFileUrl) {
                return {
                  success: false,
                  name: file.name,
                  error: "fileUrl is required when sourceType is 'url'.",
                };
              }
              const upload = await streamingUploadFromUrl({
                sourceUrl: effectiveFileUrl,
                name: file.name,
                mediaTypeName,
                parentId: model.parentId,
              });
              return toSuccessResult(upload);
            }

            const temporaryFileId = uuidv4();
            const upload = await uploadMediaFile(client, {
              sourceType: effectiveSourceType,
              name: file.name,
              mediaTypeName,
              filePath: file.filePath,
              fileUrl: effectiveFileUrl,
              fileAsBase64: effectiveSourceType === "base64" ? file.fileAsBase64 : undefined,
              parentId: model.parentId,
              temporaryFileId,
              base64MaxBytes,
            });
            return toSuccessResult(upload);
          } catch (error) {
            return { success: false, name: file.name, error: (error as Error).message };
          }
        },
      );

      const successCount = results.filter(r => r.success).length;
      const failureCount = results.filter(r => !r.success).length;

      return createToolResult({
        summary: `Processed ${model.files.length} files: ${successCount} succeeded, ${failureCount} failed`,
        results
      });
    }),
  } satisfies ToolDefinition<typeof schema.shape, typeof createMediaMultipleOutputSchema.shape>;

  return withStandardDecorators(tool);
}

export default createCreateMediaMultipleTool({ allowFilePath: true });
