import GetMemberTool from "./get/get-member.js";
import CreateMemberTool from "./post/create-member.js";
import ValidateMemberTool from "./post/validate-member.js";
import DeleteMemberTool from "./delete/delete-member.js";
import UpdateMemberTool from "./put/update-member.js";
import ValidateMemberUpdateTool from "./put/validate-member-update.js";
import FindMemberTool from "./get/find-member.js";
import GetMemberAreReferencedTool from "./get/get-member-are-referenced.js";
import GetMemberByIdReferencedByTool from "./get/get-member-by-id-referenced-by.js";
import GetMemberByIdReferencedDescendantsTool from "./get/get-member-by-id-referenced-descendants.js";
import GetItemMemberSearchTool from "./get/get-item-member-search.js";
import GetMemberTypeSchemaTool from "./get/get-member-type-schema.js";
import GetMemberAncestorsBatchTool from "./get/get-member-ancestors-batch.js";
import { CurrentUserResponseModel } from "@/umbraco-api/schemas/index.js";
import { isUmbracoAtLeast } from "../../runtime-context.js";
import { AuthorizationPolicies } from "auth/umbraco-auth-policies.js";
import {
  type ToolCollectionExport,
} from "@umbraco-cms/mcp-server-sdk";
import type { CollectionTools } from "../collection-tools.js";

export const MemberCollection: ToolCollectionExport = {
  metadata: {
    name: 'member',
    displayName: 'Members',
    description: 'Member account management and administration',
    dependencies: []
  },
  tools: (user: CurrentUserResponseModel, options?: { umbracoVersion?: string }) => {
    const tools: CollectionTools = [];
    if (AuthorizationPolicies.SectionAccessMembers(user)) {

      tools.push(GetMemberTool);
      tools.push(CreateMemberTool);
      tools.push(ValidateMemberTool);
      tools.push(DeleteMemberTool);
      tools.push(UpdateMemberTool);
      tools.push(ValidateMemberUpdateTool);
      tools.push(GetMemberAreReferencedTool);
      tools.push(GetMemberByIdReferencedByTool);
      tools.push(GetMemberByIdReferencedDescendantsTool);
      // Schema API endpoint introduced in Umbraco 17.4; omit on older versions.
      if (isUmbracoAtLeast(17, 4, options?.umbracoVersion)) {
        tools.push(GetMemberTypeSchemaTool);
      }
    }
    tools.push(FindMemberTool);
    tools.push(GetItemMemberSearchTool);
    tools.push(GetMemberAncestorsBatchTool);

    return tools;
  }
};

// Backwards compatibility export
export const MemberTools = (user: CurrentUserResponseModel) => {
  return MemberCollection.tools(user);
}; 