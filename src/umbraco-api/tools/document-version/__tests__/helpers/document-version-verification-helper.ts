import { UmbracoManagementClient } from "@umb-management-client";
import { DocumentTestHelper } from "../../../document/__tests__/helpers/document-test-helper.js";
import {
  BLANK_UUID,
} from "@umbraco-cms/mcp-server-sdk";

type NormalizableVersion = {
  id?: string;
  createDate?: string;
  publishDate?: string | null;
};

type NormalizedVersion<T> = Omit<T, "id" | "createDate" | "publishDate"> & {
  id: string;
  createDate?: string;
  publishDate?: string | null;
};

export class DocumentVersionVerificationHelper {
  static async findDocumentVersions(
    documentId: string,
    forSnapshot: boolean = false,
    culture?: string
  ) {
    const client = UmbracoManagementClient.getClient();
    const response = await client.getDocumentVersion({ documentId, culture });
    // Skip Zod validation for now due to datetime format issues
    const result = response;

    if (forSnapshot) {
      return result.items.map((item) => ({
        ...item,
        id: BLANK_UUID,
      }));
    }

    return result.items;
  }

  static async getDocumentVersion(
    versionId: string,
    forSnapshot: boolean = false
  ) {
    const client = UmbracoManagementClient.getClient();
    const response = await client.getDocumentVersionById(versionId);
    // Skip Zod validation for now due to datetime format issues
    const output = response;
    
    if (forSnapshot) {
      return {
        ...output,
        id: BLANK_UUID,
      };
    }
    
    return output;
  }

  static async cleanup(documentName: string): Promise<void> {
    await DocumentTestHelper.cleanup(documentName);
  }

  static normalizeIds<T extends NormalizableVersion>(versions: T[]): NormalizedVersion<T>[];
  static normalizeIds<T extends NormalizableVersion>(versions: T): NormalizedVersion<T>;
  static normalizeIds<T extends NormalizableVersion>(
    versions: T | T[]
  ): NormalizedVersion<T> | NormalizedVersion<T>[] {
    const normalizeVersion = (version: T): NormalizedVersion<T> => ({
      ...version,
      id: BLANK_UUID,
      // Normalize dates for consistent snapshots
      ...(version.createDate && { createDate: "NORMALIZED_DATE" }),
      ...(version.publishDate && { publishDate: "NORMALIZED_DATE" }),
    });

    if (Array.isArray(versions)) {
      return versions.map(normalizeVersion);
    }
    
    return normalizeVersion(versions);
  }
}