import GetDocumentVersionTool from "./get/get-document-version.js";
import GetDocumentVersionByIdTool from "./get/get-document-version-by-id.js";
import UpdateDocumentVersionPreventCleanupTool from "./put/update-document-version-prevent-cleanup.js";
import CreateDocumentVersionRollbackTool from "./post/create-document-version-rollback.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const DocumentVersionCollection: ToolCollectionExport = {
  metadata: {
    name: 'document-version',
    displayName: 'Document Version',
    description: 'Document version management and rollback operations',
    dependencies: ['document']
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [];

    if (AuthorizationPolicies.SectionAccessContent(user)) {
      tools.push(GetDocumentVersionTool);
      tools.push(GetDocumentVersionByIdTool);
      tools.push(UpdateDocumentVersionPreventCleanupTool);
      tools.push(CreateDocumentVersionRollbackTool);
    }

    return tools;
  }
};

// Backwards compatibility export
export const DocumentVersionTools = (user: CurrentUserResponseModel) => {
  return DocumentVersionCollection.tools(user);
};