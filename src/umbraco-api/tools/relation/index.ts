import GetRelationByRelationTypeIdTool from "./get/get-relation-by-relation-type-id.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const RelationCollection: ToolCollectionExport = {
  metadata: {
    name: 'relation',
    displayName: 'Relation',
    description: 'Relation management and querying'
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [];

    if (AuthorizationPolicies.TreeAccessRelationTypes(user)) {
      tools.push(GetRelationByRelationTypeIdTool);
    }

    return tools;
  }
};

// Backwards compatibility export (can be removed later)
export const RelationTools = (user: CurrentUserResponseModel) => {
  return RelationCollection.tools(user);
};