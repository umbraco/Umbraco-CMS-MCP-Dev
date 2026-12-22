import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { normalizeObjectSchema } from "@modelcontextprotocol/sdk/server/zod-compat.js";
import { expectToolSchemasAcceptUmbracoKeys, NON_RFC_UMBRACO_KEYS } from "@umbraco-cms/mcp-server-sdk/testing";
import { availableCollections } from "../collection-registry.js";
import { sections } from "auth/umbraco-auth-policies.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/currentUserResponseModel.js";
import { postTemporaryFileBody } from "@/umbraco-api/temporary-file/types.zod.js";
import { WebhookBuilder } from "../webhook/__tests__/helpers/webhook-builder.js";

/**
 * Umbraco uses GUIDs that are not RFC 4122 compliant UUIDs. For example,
 * document version IDs are sequential integers packed into GUID format
 * (e.g. 000005e3-0000-0000-0000-000000000000) and other entity keys can
 * have non-RFC variant/version nibbles (e.g. 42d9a83d-5d30-5407-d6d2-be57b1161476).
 * Zod's uuid() enforces RFC 4122 version/variant bits and rejects these.
 *
 * 1) The Orval afterAllFilesWrite hook `postProcessZodFiles` replaces zod.uuid()
 *    with zod.guid() in generated files.
 * 2) Hand-written tool schemas must use z.guid() (not z.string().uuid())
 *    for any field holding an Umbraco key.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const zodFilePath = path.resolve(
  __dirname,
  "../../api/umbracoManagementAPI.zod.ts"
);

const EXTRA_VALID_UMBRACO_GUIDS = [
  "00000000-0000-0000-0000-000000000000", // blank GUID
  "a1b2c3d4-e5f6-4789-abcd-0123456789ab", // standard RFC 4122 v4 UUID
];

const VALID_UMBRACO_GUIDS = [...NON_RFC_UMBRACO_KEYS, ...EXTRA_VALID_UMBRACO_GUIDS];

const MALFORMED_GUIDS = [
  "not-a-guid",
  "000005e3000000000000000000000000", // missing dashes
  "000005e3-0000-0000-0000-00000000000", // wrong length (35 chars)
  "000005e3-0000-0000-0000-00000000000g", // non-hex character
];

interface KeyField {
  path: string;
  schema: z.ZodType;
  format: string;
}

/** Format-bearing entry in a Zod string schema's checks (shape varies across Zod versions). */
interface LooseZodCheck {
  format?: string;
  def?: { format?: string };
  _zod?: { def?: { format?: string } };
}

/**
 * Loose view of a Zod schema definition — Zod 4 exposes it as `def`, Zod 3 as `_def`.
 * Only the fields this walker reads are listed; which are present depends on `type`.
 * Nested schemas are left as `unknown` because collectKeyFields re-validates them.
 */
interface LooseZodDef {
  type?: string;
  format?: string;
  checks?: LooseZodCheck[];
  shape?: Record<string, unknown>;
  element?: unknown;
  items?: unknown;
  innerType?: unknown;
  options?: unknown[];
  left?: unknown;
  right?: unknown;
  keyType?: unknown;
  valueType?: unknown;
  in?: unknown;
}

function getDef(schema: object): LooseZodDef | undefined {
  const internals = schema as { def?: LooseZodDef; _def?: LooseZodDef };
  return internals.def ?? internals._def;
}

function getStringKeyFormat(schema: z.ZodType): string | undefined {
  const def = getDef(schema);
  if (!def || def.type !== "string") return undefined;

  if (def.format === "uuid" || def.format === "guid") {
    return def.format;
  }

  const checks: LooseZodCheck[] = def.checks ?? [];
  for (const check of checks) {
    const checkFormat = check?.format ?? check?.def?.format ?? check?._zod?.def?.format;
    if (checkFormat === "uuid" || checkFormat === "guid") {
      return checkFormat;
    }
  }

  return undefined;
}

function collectKeyFields(schema: unknown, prefix: string, results: KeyField[], visited = new Set<unknown>()): void {
  if (!schema || typeof schema !== "object" || visited.has(schema)) return;
  visited.add(schema);

  const zodSchema = schema as z.ZodType;
  const def = getDef(zodSchema);
  if (!def) return;

  const keyFormat = getStringKeyFormat(zodSchema);
  if (keyFormat) {
    results.push({ path: prefix, schema: zodSchema, format: keyFormat });
    return;
  }

  switch (def.type) {
    case "object": {
      const shape = def.shape ?? {};
      for (const [key, value] of Object.entries(shape)) {
        collectKeyFields(value, prefix ? `${prefix}.${key}` : key, results, visited);
      }
      break;
    }
    case "array": {
      const element = def.element ?? def.items;
      collectKeyFields(element, `${prefix}[]`, results, visited);
      break;
    }
    case "optional":
    case "nullable":
    case "default":
    case "prefault":
    case "nonoptional":
    case "readonly":
    case "catch": {
      collectKeyFields(def.innerType, prefix, results, visited);
      break;
    }
    case "union": {
      const options: unknown[] = def.options ?? [];
      options.forEach((opt, i) => {
        collectKeyFields(opt, `${prefix}|union[${i}]`, results, visited);
      });
      break;
    }
    case "intersection": {
      collectKeyFields(def.left, prefix, results, visited);
      collectKeyFields(def.right, prefix, results, visited);
      break;
    }
    case "record": {
      collectKeyFields(def.keyType, `${prefix}.<key>`, results, visited);
      collectKeyFields(def.valueType, `${prefix}.<value>`, results, visited);
      break;
    }
    case "tuple": {
      const items = (def.items ?? []) as unknown[];
      items.forEach((item, i) => {
        collectKeyFields(item, `${prefix}[${i}]`, results, visited);
      });
      break;
    }
    case "pipe": {
      collectKeyFields(def.in, prefix, results, visited);
      break;
    }
  }
}

const adminUser: CurrentUserResponseModel = {
  allowedSections: Object.values(sections),
  fallbackPermissions: [
    "Umb.Document.Read",
    "Umb.Document.Create",
    "Umb.Document.Update",
    "Umb.Document.Delete",
    "Umb.Document.Publish",
    "Umb.Document.Unpublish",
    "Umb.Document.Rollback",
    "Umb.Document.Move",
    "Umb.Document.Copy",
    "Umb.Document.Sort",
    "Umb.Document.CultureAndHostnames",
    "Umb.Document.PublicAccess",
    "Umb.Document.Permissions",
    "Umb.Document.Notifications",
    "Umb.Document.CreateBlueprint",
    "Umb.Document.RecycleBin",
  ],
  userGroupIds: [{ id: "7E76AB0F-15B8-40E0-8E8B-B1E20E998F42" }],
  isAdmin: true,
  id: "test-admin",
  email: "admin@test.com",
  userName: "admin",
  name: "Test Admin",
  languageIsoCode: "en-US",
  documentStartNodeIds: [],
  mediaStartNodeIds: [],
  avatarUrls: [],
  languages: [],
  hasAccessToAllLanguages: true,
  hasAccessToSensitiveData: true,
} as unknown as CurrentUserResponseModel;

// Only used for the malformed-string rejection sweep below: the SDK's
// expectToolSchemasAcceptUmbracoKeys already covers tool discovery and
// non-RFC-key acceptance via its own permissive-user enumeration.
const allTools = availableCollections.flatMap((collection) => collection.tools(adminUser));

describe("generated zod schemas use guid() not uuid()", () => {
  let content: string;

  beforeAll(() => {
    content = fs.readFileSync(zodFilePath, "utf8");
  });

  it("should not contain zod.uuid() calls", () => {
    const uuidMatches = content.match(/zod\.uuid\(\)/g);
    expect(uuidMatches).toBeNull();
  });

  it("should contain zod.guid() calls", () => {
    const guidMatches = content.match(/zod\.guid\(\)/g);
    expect(guidMatches).not.toBeNull();
    expect(guidMatches!.length).toBeGreaterThan(0);
  });
});

describe("all tool input and output schemas accept non-RFC 4122 Umbraco GUIDs", () => {
  it("declares no strict uuid() on any tool input or output key field", () => {
    // Real count on the v17 line is ~876 as of this writing; 850 leaves headroom for
    // legitimate growth while still catching a collection or a large batch
    // of tools silently dropping out of the walk.
    expectToolSchemasAcceptUmbracoKeys(availableCollections, { minGuidFields: 850 });
  });

  it("every GUID/UUID key field across all tool input and output schemas rejects malformed strings", () => {
    // expectToolSchemasAcceptUmbracoKeys (above) only asserts non-RFC Umbraco
    // keys are accepted; it never feeds a malformed value through a schema.
    // Keep that direction covered locally per issue #792's requirement 4.
    const failures: string[] = [];
    let checkedFields = 0;

    for (const tool of allTools) {
      const schemas: Array<["input" | "output", unknown]> = [
        ["input", tool.inputSchema],
        ["output", tool.outputSchema],
      ];

      for (const [side, rawSchema] of schemas) {
        if (!rawSchema) continue;
        const normalized = normalizeObjectSchema(rawSchema as never) ?? rawSchema;
        const fields: KeyField[] = [];
        collectKeyFields(normalized, "", fields);

        for (const field of fields) {
          checkedFields++;
          for (const badGuid of MALFORMED_GUIDS) {
            if (field.schema.safeParse(badGuid).success) {
              failures.push(
                `${tool.name} (${side}) field "${field.path}" [format=${field.format}] accepted malformed GUID "${badGuid}"`
              );
            }
          }
        }
      }
    }

    expect(checkedFields).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("temporary-file postTemporaryFileBody accepts non-RFC 4122 Umbraco GUIDs and rejects malformed strings", () => {
    const fields: KeyField[] = [];
    collectKeyFields(postTemporaryFileBody, "", fields);
    expect(fields.length).toBeGreaterThan(0);

    const failures: string[] = [];
    for (const field of fields) {
      for (const validGuid of VALID_UMBRACO_GUIDS) {
        if (!field.schema.safeParse(validGuid).success) {
          failures.push(`postTemporaryFileBody.${field.path} rejected "${validGuid}"`);
        }
      }
      for (const badGuid of MALFORMED_GUIDS) {
        if (field.schema.safeParse(badGuid).success) {
          failures.push(`postTemporaryFileBody.${field.path} accepted malformed "${badGuid}"`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("WebhookBuilder.withContentTypeKeys accepts non-RFC 4122 Umbraco GUIDs and rejects malformed strings", () => {
    const builder = new WebhookBuilder();
    for (const validGuid of VALID_UMBRACO_GUIDS) {
      expect(() => builder.withContentTypeKeys([validGuid])).not.toThrow();
    }
    for (const badGuid of MALFORMED_GUIDS) {
      expect(() => builder.withContentTypeKeys([badGuid])).toThrow();
    }
  });
});
