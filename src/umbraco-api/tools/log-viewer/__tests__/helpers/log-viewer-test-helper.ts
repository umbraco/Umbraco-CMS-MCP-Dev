import { UmbracoManagementClient } from "@umb-management-client";
import {
  getLogViewerLogResponse,
  getLogViewerSavedSearchResponse,
} from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { z } from "zod";
import type { PagedLogTemplateResponseModel, SavedLogSearchResponseModel } from "@/umbraco-api/schemas/index.js";

type LogViewerLog = z.infer<typeof getLogViewerLogResponse>;
type LogViewerSavedSearch = z.infer<typeof getLogViewerSavedSearchResponse>;

export class LogViewerTestHelper {
  static async findSavedSearch(name: string): Promise<SavedLogSearchResponseModel | undefined> {
    const client = UmbracoManagementClient.getClient();
    const response = await client.getLogViewerSavedSearch({ take: 100 });
    return response.items.find((item) => item.name === name);
  }

  static async cleanup(name: string): Promise<void> {
    // Check if the saved search exists before trying to delete it
    // This avoids 404 errors that get logged by the HTTP client
    const existingSearch = await this.findSavedSearch(name);
    if (existingSearch) {
      const client = UmbracoManagementClient.getClient();
      await client.deleteLogViewerSavedSearchByName(name);
    }
  }

  static verifyLogResponse(log: LogViewerLog) {
    expect(log).toBeDefined();
    expect(log.total).toBeGreaterThan(0);
    expect(log.items).toBeArray();
    if (log.items.length > 0) {
      expect(log.items[0]).toEqual(
        expect.objectContaining({
          timestamp: expect.any(String),
          level: expect.stringMatching(
            /^(Verbose|Debug|Information|Warning|Error|Fatal)$/
          ),
          messageTemplate: expect.any(String),
          renderedMessage: expect.any(String),
          properties: expect.any(Array),
          exception: expect.toBeOneOf([expect.any(Object), expect.any(String), null]),
        })
      );
    }
  }

  static verifyMessageTemplateResponse(response: PagedLogTemplateResponseModel) {
    // Verify the response structure
    expect(response).toEqual(
      expect.objectContaining({
        total: expect.any(Number),
        items: expect.any(Array),
      })
    );

    // If there are items, verify their structure
    if (response.items.length > 0) {
      expect(response.items[0]).toEqual(
        expect.objectContaining({
          messageTemplate: expect.any(String),
          count: expect.any(Number),
        })
      );
    }
  }

  static verifySavedSearchResponse(response: LogViewerSavedSearch) {
    expect(response).toBeDefined();
    expect(response.total).toBeGreaterThanOrEqual(0);
    expect(response.items).toBeArray();
    if (response.items.length > 0) {
      expect(response.items[0]).toEqual(
        expect.objectContaining({
          name: expect.any(String),
          query: expect.any(String),
        })
      );
    }
  }
}
