import { UmbracoManagementClient } from "@umb-management-client";
import { getTagResponse } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import type { GetTagParams } from "@/umbraco-api/schemas/index.js";
import { z } from "zod";

type TagItem = z.infer<typeof getTagResponse>["items"][number];

export interface TagSearchModel {
  query?: string;
  tagGroup?: string;
}

export class TagTestBuilder {
  private model: Partial<TagSearchModel> = {};

  withQuery(query: string): TagTestBuilder {
    this.model.query = query;
    return this;
  }

  withTagGroup(tagGroup: string): TagTestBuilder {
    this.model.tagGroup = tagGroup;
    return this;
  }

  build(): TagSearchModel {
    return this.model as TagSearchModel;
  }

  async findTag(tagText: string): Promise<TagItem | undefined> {
    const client = UmbracoManagementClient.getClient();
    const response = await client.getTag({ query: tagText });
    const result = getTagResponse.parse(response);
    return result.items.find(tag =>
      tag.text?.toLowerCase() === tagText.toLowerCase()
    );
  }

  async searchTags(): Promise<TagItem[]> {
    const model = this.build();
    const client = UmbracoManagementClient.getClient();

    const params: GetTagParams = {};
    if (model.query) params.query = model.query;
    if (model.tagGroup) params.tagGroup = model.tagGroup;

    const response = await client.getTag(params);
    const result = getTagResponse.parse(response);
    return result.items;
  }
}