import GetTagsTool from "./get/get-tags.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const TagCollection: ToolCollectionExport = {
  metadata: {
    name: 'tag',
    displayName: 'Tag Management',
    description: 'Tag management and retrieval',
    dependencies: []
  },
  tools: () => {
    const tools: CollectionTools = [GetTagsTool];
    return tools;
  }
};