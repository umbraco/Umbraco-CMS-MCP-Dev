import { createCreateMediaTool } from "./post/create-media.js";
import { createCreateMediaMultipleTool } from "./post/create-media-multiple.js";
import CreateMediaFolderTool from "./post/create-media-folder.js";
import DeleteMediaTool from "./delete/delete-media.js";
import GetMediaByIdTool from "./get/get-media-by-id.js";
import UpdateMediaTool from "./put/update-media.js";
import GetMediaConfigurationTool from "./get/get-media-configuration.js";
import GetMediaUrlsTool from "./get/get-media-urls.js";
import ValidateMediaTool from "./post/validate-media.js";
import ValidateMediaUpdateTool from "./put/validate-media.js";
import SortMediaTool from "./put/sort-media.js";
import SortMediaChildrenTool from "./put/sort-media-children.js";
import SortMediaRootChildrenTool from "./put/sort-media-root-children.js";
import GetMediaByIdArrayTool from "./get/get-media-by-id-array.js";
import MoveMediaTool from "./put/move-media.js";
import GetMediaAncestorsTool from "./items/get/get-ancestors.js";
import GetMediaAncestorsBatchTool from "./items/get/get-ancestors-batch.js";
import GetMediaChildrenTool from "./items/get/get-children.js";
import GetMediaSiblingsTool from "./items/get/get-siblings.js";
import GetMediaRootTool from "./items/get/get-root.js";
import GetMediaAuditLogTool from "./get/get-media-audit-log.js";
import GetMediaRecycleBinRootTool from "./items/get/get-recycle-bin-root.js";
import GetMediaRecycleBinChildrenTool from "./items/get/get-recycle-bin-children.js";
import GetMediaRecycleBinSiblingsTool from "./items/get/get-recycle-bin-siblings.js";
import EmptyRecycleBinTool from "./delete/empty-recycle-bin.js";
import RestoreFromRecycleBinTool from "./put/restore-from-recycle-bin.js";
import MoveMediaToRecycleBinTool from "./put/move-to-recycle-bin.js";
import DeleteFromRecycleBinTool from "./delete/delete-from-recycle-bin.js";
import DeleteMediaRecycleBinItemTool from "./delete/delete-recycle-bin-item.js";
import GetMediaAreReferencedTool from "./get/get-media-are-referenced.js";
import GetMediaByIdReferencedByTool from "./get/get-media-by-id-referenced-by.js";
import GetMediaByIdReferencedDescendantsTool from "./get/get-media-by-id-referenced-descendants.js";
import GetCollectionMediaTool from "./get/get-collection-media.js";
import GetRecycleBinMediaReferencedByTool from "./get/get-recycle-bin-media-referenced-by.js";
import GetRecycleBinMediaOriginalParentTool from "./get/get-recycle-bin-media-original-parent.js";
import GetMediaTypeSchemaTool from "./get/get-media-type-schema.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import { isUmbracoAtLeast, getBase64MaxBytes, isFilePathUploadAllowed } from "../../runtime-context.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const MediaCollection: ToolCollectionExport = {
  metadata: {
    name: 'media',
    displayName: 'Media',
    description: 'Media asset management and organization',
    dependencies: ['temporary-file']
  },
  tools: (user: CurrentUserResponseModel, options?: { umbracoVersion?: string }) => {
    const tools: CollectionTools = [];

    tools.push(GetMediaByIdTool);

    if (AuthorizationPolicies.SectionAccessForMediaTree(user)) {
      tools.push(GetMediaAncestorsTool);
      tools.push(GetMediaAncestorsBatchTool);
      tools.push(GetMediaChildrenTool);
      tools.push(GetMediaSiblingsTool);
      tools.push(GetMediaRootTool);
    }

    if (AuthorizationPolicies.SectionAccessMedia(user)) {
      const allowFilePath = isFilePathUploadAllowed();
      tools.push(createCreateMediaTool({ allowFilePath, base64MaxBytes: getBase64MaxBytes() }));
      tools.push(createCreateMediaMultipleTool({ allowFilePath }));
      tools.push(CreateMediaFolderTool);
      tools.push(DeleteMediaTool);
      tools.push(UpdateMediaTool);
      tools.push(GetMediaConfigurationTool);
      tools.push(GetMediaUrlsTool);
      tools.push(ValidateMediaTool);
      tools.push(ValidateMediaUpdateTool);
      tools.push(SortMediaTool);
      // sort-children endpoints introduced in Umbraco 17.6; omit on older versions.
      if (isUmbracoAtLeast(17, 6, options?.umbracoVersion)) {
        tools.push(SortMediaChildrenTool);
        tools.push(SortMediaRootChildrenTool);
      }
      tools.push(GetMediaByIdArrayTool);
      tools.push(MoveMediaTool);
      tools.push(GetMediaAuditLogTool);
      tools.push(GetMediaRecycleBinRootTool);
      tools.push(GetMediaRecycleBinChildrenTool);
      tools.push(GetMediaRecycleBinSiblingsTool);
      tools.push(EmptyRecycleBinTool);
      tools.push(RestoreFromRecycleBinTool);
      tools.push(MoveMediaToRecycleBinTool);
      tools.push(DeleteFromRecycleBinTool);
      tools.push(DeleteMediaRecycleBinItemTool);
      tools.push(GetMediaAreReferencedTool);
      tools.push(GetMediaByIdReferencedByTool);
      tools.push(GetMediaByIdReferencedDescendantsTool);
      tools.push(GetCollectionMediaTool);
      tools.push(GetRecycleBinMediaReferencedByTool);
      tools.push(GetRecycleBinMediaOriginalParentTool);
      // Schema API endpoint introduced in Umbraco 17.4; omit on older versions.
      if (isUmbracoAtLeast(17, 4, options?.umbracoVersion)) {
        tools.push(GetMediaTypeSchemaTool);
      }
    }

    return tools;
  }
};

// Backwards compatibility export
export const MediaTools = (user: CurrentUserResponseModel) => {
  return MediaCollection.tools(user);
};