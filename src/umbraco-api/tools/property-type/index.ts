import GetPropertyTypeIsUsedTool from "./get/get-property-type-is-used.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const PropertyTypeCollection: ToolCollectionExport = {
  metadata: {
    name: 'property-type',
    displayName: 'Property Types',
    description: 'Property type usage and validation utilities',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [GetPropertyTypeIsUsedTool];
    return tools
  }
};

// Backwards compatibility export
export const PropertyTypeTools = (user: CurrentUserResponseModel) => {
  return PropertyTypeCollection.tools(user);
};
