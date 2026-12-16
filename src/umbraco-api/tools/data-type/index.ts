import CreateDataTypeTool from "./post/create-data-type.js";
import DeleteDataTypeTool from "./delete/delete-data-type.js";
import FindDataTypeTool from "./get/find-data-type.js";
import GetDataTypeTool from "./get/get-data-type.js";
import GetDataTypesByIdArrayTool from "./get/get-data-type-by-id-array.js";
import GetDataTypeBatchTool from "./get/get-data-type-batch.js";
import GetDataTypeConfigurationTool from "./get/get-data-type-configuration.js";
import GetDataTypeSchemaTool from "./get/get-data-type-schema.js";
import GetDataTypeSchemasTool from "./get/get-data-type-schemas.js";
import UpdateDataTypeTool from "./put/update-data-type.js";
import CopyDataTypeTool from "./post/copy-data-type.js";
import IsUsedDataTypeTool from "./get/is-used-data-type.js";
import MoveDataTypeTool from "./put/move-data-type.js";
import GetReferencesDataTypeTool from "./get/get-references-data-type.js";
import CreateDataTypeFolderTool from "./folders/post/create-folder.js";
import DeleteDataTypeFolderTool from "./folders/delete/delete-folder.js";
import GetDataTypeFolderTool from "./folders/get/get-folder.js";
import GetDataTypeSearchTool from "./items/get/get-search.js";
import UpdateDataTypeFolderTool from "./folders/put/update-folder.js";
import GetDataTypeRootTool from "./items/get/get-root.js";
import GetDataTypeChildrenTool from "./items/get/get-children.js";
import GetDataTypeSiblingsTool from "./items/get/get-siblings.js";
import GetDataTypeAncestorsTool from "./items/get/get-ancestors.js";
import GetDataTypeAncestorsBatchTool from "./items/get/get-ancestors-batch.js";
import GetDataTypeTreeSearchTool from "./items/get/get-tree-search.js";
import GetAllDataTypesTool from "./items/get/get-all.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { isUmbracoAtLeast } from "../../runtime-context.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const DataTypeCollection: ToolCollectionExport = {
  metadata: {
    name: 'data-type',
    displayName: 'Data Types',
    description: 'Data type definitions and management',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel, options?: { umbracoVersion?: string }) => {
    const tools: CollectionTools = [GetDataTypeSearchTool];

    if (AuthorizationPolicies.TreeAccessDocumentsOrMediaOrMembersOrContentTypes(user)) {
      tools.push(GetReferencesDataTypeTool);
      tools.push(IsUsedDataTypeTool);
      tools.push(GetDataTypeTool);
      tools.push(GetDataTypesByIdArrayTool);
      tools.push(GetDataTypeBatchTool);
      tools.push(GetDataTypeConfigurationTool);
      tools.push(GetDataTypeSchemaTool);
      // Batch schema API endpoint introduced in Umbraco 17.4; only register on 17.4+.
      if (isUmbracoAtLeast(17, 4, options?.umbracoVersion)) {
        tools.push(GetDataTypeSchemasTool);
      }
    }

    if (AuthorizationPolicies.TreeAccessDataTypes(user)) {
      tools.push(GetDataTypeRootTool);
      tools.push(GetDataTypeChildrenTool);
      tools.push(GetDataTypeSiblingsTool);
      tools.push(GetDataTypeAncestorsTool);
      tools.push(GetDataTypeAncestorsBatchTool);
      tools.push(GetDataTypeTreeSearchTool);
      tools.push(GetAllDataTypesTool);

      tools.push(DeleteDataTypeTool);
      tools.push(CreateDataTypeTool);
      tools.push(UpdateDataTypeTool);

      tools.push(CopyDataTypeTool);
      tools.push(MoveDataTypeTool);
    }

    if (AuthorizationPolicies.TreeAccessDocumentsOrDocumentTypes(user)) {
      tools.push(FindDataTypeTool);
    }

    if (AuthorizationPolicies.TreeAccessDataTypes(user)) {
      tools.push(CreateDataTypeFolderTool);
      tools.push(DeleteDataTypeFolderTool);
      tools.push(GetDataTypeFolderTool);
      tools.push(UpdateDataTypeFolderTool);
    }

    return tools;
  }
};
