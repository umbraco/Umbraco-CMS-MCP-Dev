import GetCulturesTool from "./get-cultures.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const CultureCollection: ToolCollectionExport = {
  metadata: {
    name: 'culture',
    displayName: 'Culture & Localization',
    description: 'Culture and localization management',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel) => {
    // Tools are now exported as objects (already decorated), not factory functions
    const tools: CollectionTools = [GetCulturesTool];
    return tools;
  }
};
