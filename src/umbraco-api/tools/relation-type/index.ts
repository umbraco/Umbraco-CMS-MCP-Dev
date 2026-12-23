import GetRelationTypeTool from "./get/get-relation-type.js";
import GetRelationTypeByIdTool from "./get/get-relation-type-by-id.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const RelationTypeCollection: ToolCollectionExport = {
  metadata: {
    name: 'relation-type',
    displayName: 'Relation Type',
    description: 'Relation type management and configuration'
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [];

    if (AuthorizationPolicies.TreeAccessRelationTypes(user)) {
      tools.push(GetRelationTypeTool);
      tools.push(GetRelationTypeByIdTool);
    }

    return tools;
  }
};

// Backwards compatibility export (can be removed later)
export const RelationTypeTools = (user: CurrentUserResponseModel) => {
  return RelationTypeCollection.tools(user);
};