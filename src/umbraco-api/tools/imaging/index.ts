import GetImagingResizeUrlsTool from "./get/get-imaging-resize-urls.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const ImagingCollection: ToolCollectionExport = {
  metadata: {
    name: 'imaging',
    displayName: 'Imaging',
    description: 'Image processing and URL generation utilities',
    dependencies: ['media']
  },
  tools: (user: CurrentUserResponseModel) => {

    const tools: CollectionTools = [];

    if (AuthorizationPolicies.SectionAccessContentOrMedia(user)) {
      tools.push(GetImagingResizeUrlsTool);
    }

    return tools;
  }
};

// Backwards compatibility export
export const ImagingTools = (user: CurrentUserResponseModel) => {
  return ImagingCollection.tools(user);
};