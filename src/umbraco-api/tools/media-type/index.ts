import GetMediaTypeConfigurationTool from "./get/get-media-type-configuration.js";
import GetMediaTypeByIdTool from "./get/get-media-type-by-id.js";
import GetMediaTypeByIdsTool from "./get/get-media-type-by-ids.js";
import GetMediaTypeBatchTool from "./get/get-media-type-batch.js";
import GetItemMediaTypeTool from "./get/get-item-media-type.js";
import GetAllowedMediaTypeTool from "./get/get-allowed.js";
import GetMediaTypeAllowedAtRootTool from "./get/get-media-type-allowed-at-root.js";
import GetMediaTypeAllowedChildrenTool from "./get/get-media-type-allowed-children.js";
import GetMediaTypeAllowedParentsTool from "./get/get-media-type-allowed-parents.js";
import GetMediaTypeCompositionReferencesTool from "./get/get-media-type-composition-references.js";
import GetMediaTypeRootTool from "./items/get/get-root.js";
import GetMediaTypeChildrenTool from "./items/get/get-children.js";
import GetMediaTypeSiblingsTool from "./items/get/get-siblings.js";
import GetMediaTypeAncestorsTool from "./items/get/get-ancestors.js";
import GetMediaTypeAncestorsBatchTool from "./items/get/get-ancestors-batch.js";
import GetMediaTypeFoldersTool from "./items/get/get-media-type-folders.js";
import GetMediaTypeFolderTool from "./folders/get/get-folder.js";
import CreateMediaTypeFolderTool from "./folders/post/create-folder.js";
import DeleteMediaTypeFolderTool from "./folders/delete/delete-folder.js";
import UpdateMediaTypeFolderTool from "./folders/put/update-folder.js";
import MoveMediaTypeFolderTool from "./folders/put/move-folder.js";
import CreateMediaTypeTool from "./post/create-media-type.js";
import CopyMediaTypeTool from "./post/copy-media-type.js";
import GetMediaTypeAvailableCompositionsTool from "./post/get-media-type-available-compositions.js";
import UpdateMediaTypeTool from "./put/update-media-type.js";
import MoveMediaTypeTool from "./put/move-media-type.js";
import DeleteMediaTypeTool from "./delete/delete-media-type.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const MediaTypeCollection: ToolCollectionExport = {
  metadata: {
    name: 'media-type',
    displayName: 'Media Types',
    description: 'Media type definitions and composition management',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel) => {
    const tools: CollectionTools = [];

    if (AuthorizationPolicies.TreeAccessMediaTypes(user)) {
      tools.push(GetMediaTypeFolderTool);
      tools.push(CreateMediaTypeFolderTool);
      tools.push(DeleteMediaTypeFolderTool);
      tools.push(UpdateMediaTypeFolderTool);
      tools.push(MoveMediaTypeFolderTool);

      tools.push(CreateMediaTypeTool);
      tools.push(CopyMediaTypeTool);
      tools.push(GetMediaTypeAvailableCompositionsTool);
      tools.push(UpdateMediaTypeTool);
      tools.push(MoveMediaTypeTool);
      tools.push(DeleteMediaTypeTool);

      tools.push(GetMediaTypeRootTool);
      tools.push(GetMediaTypeChildrenTool);
      tools.push(GetMediaTypeSiblingsTool);
      tools.push(GetMediaTypeAncestorsTool);
      tools.push(GetMediaTypeAncestorsBatchTool);
      tools.push(GetMediaTypeFoldersTool);
    }

    if (AuthorizationPolicies.TreeAccessMediaOrMediaTypes(user)) {
      tools.push(GetMediaTypeByIdTool);
      tools.push(GetMediaTypeByIdsTool);
      tools.push(GetMediaTypeBatchTool);
      tools.push(GetItemMediaTypeTool);
      tools.push(GetMediaTypeConfigurationTool);
      tools.push(GetAllowedMediaTypeTool);
      tools.push(GetMediaTypeAllowedAtRootTool);
      tools.push(GetMediaTypeAllowedChildrenTool);
      tools.push(GetMediaTypeAllowedParentsTool);
      tools.push(GetMediaTypeCompositionReferencesTool);
    }

    return tools;
  }
};

// Backwards compatibility export
export const MediaTypeTools = (user: CurrentUserResponseModel) => {
  return MediaTypeCollection.tools(user);
}; 
