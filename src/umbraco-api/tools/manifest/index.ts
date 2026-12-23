import GetManifestManifestTool from "./get/get-manifest-manifest.js";
import GetManifestManifestPrivateTool from "./get/get-manifest-manifest-private.js";
import GetManifestManifestPublicTool from "./get/get-manifest-manifest-public.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const ManifestCollection: ToolCollectionExport = {
  metadata: {
    name: 'manifest',
    displayName: 'Manifest',
    description: 'System manifests and extension definitions',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [];

    if (AuthorizationPolicies.SectionAccessSettings(user)) {
      tools.push(GetManifestManifestTool);
      tools.push(GetManifestManifestPrivateTool);
      tools.push(GetManifestManifestPublicTool);
    }

    return tools;
  }
};

// Backwards compatibility export
export const ManifestTools = (user: CurrentUserResponseModel) => {
  return ManifestCollection.tools(user);
};