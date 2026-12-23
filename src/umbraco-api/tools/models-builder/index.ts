import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import GetModelsBuilderDashboardTool from "./get/get-models-builder-dashboard.js";
import GetModelsBuilderStatusTool from "./get/get-models-builder-status.js";
import PostModelsBuilderBuildTool from "./post/post-models-builder-build.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const ModelsBuilderCollection: ToolCollectionExport = {
  metadata: {
    name: 'models-builder',
    displayName: 'Models Builder',
    description: 'Models Builder management and code generation',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel) => {

    const tools: CollectionTools = [];

    if (AuthorizationPolicies.SectionAccessSettings(user)) {
      tools.push(GetModelsBuilderDashboardTool);
      tools.push(GetModelsBuilderStatusTool);
      tools.push(PostModelsBuilderBuildTool);
    }

    return tools;
  }
};

// Backwards compatibility export
export const ModelsBuilderTools = (user: CurrentUserResponseModel) => {
  return ModelsBuilderCollection.tools(user);
};