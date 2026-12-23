import { UmbracoManagementClient } from "@umb-management-client";
import {
  CreateDocumentRequestModel,
  DocumentTreeItemResponseModel,
  UpdateDocumentRequestModel,
} from "@/umbraco-api/schemas/index.js";
import { postDocumentBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { DocumentTestHelper } from "./document-test-helper.js";
import {
  CONTENT_DOCUMENT_TYPE_ID,
  ROOT_DOCUMENT_TYPE_ID,
} from "../../../../../constants/constants.js";

export const TEST_DOMAIN = { domainName: "example.com", isoCode: "en-US" };

// The created item is looked up from the tree; updateName() also forwards
// template/values, which tree items do not carry.
type CreatedDocumentItem = DocumentTreeItemResponseModel &
  Partial<Pick<UpdateDocumentRequestModel, "template" | "values">>;

export class DocumentBuilder {
  private model: Partial<CreateDocumentRequestModel> = {
    values: [],
    variants: [],
    parent: null,
    template: null,
    // documentType is not set by default
  };

  private createdItem: CreatedDocumentItem | null | undefined = null;

  withName(name: string): DocumentBuilder {
    this.model.variants = [
      {
        culture: null,
        segment: null,
        name: name,
      },
    ];
    return this;
  }

  withParent(parentId: string): DocumentBuilder {
    this.model.parent = { id: parentId };
    return this;
  }

  withDocumentType(documentTypeId: string): DocumentBuilder {
    this.model.documentType = { id: documentTypeId };
    return this;
  }

  withRootDocumentType(): DocumentBuilder {
    this.model.documentType = { id: ROOT_DOCUMENT_TYPE_ID };
    return this;
  }

  withContentDocumentType(): DocumentBuilder {
    this.model.documentType = { id: CONTENT_DOCUMENT_TYPE_ID };
    return this;
  }

  withValue(
    alias: string,
    value: unknown,
    culture: string | null = null,
    segment: string | null = null
  ): DocumentBuilder {
    if (!this.model.values) this.model.values = [];
    this.model.values.push({ alias, value, culture, segment });
    return this;
  }

  withVariant(
    name: string,
    culture: string | null = null,
    segment: string | null = null
  ): DocumentBuilder {
    if (!this.model.variants) this.model.variants = [];
    this.model.variants.push({ name, culture, segment });
    return this;
  }

  build(): CreateDocumentRequestModel {
    return this.model as CreateDocumentRequestModel;
  }

  async create(): Promise<DocumentBuilder> {
    const client = UmbracoManagementClient.getClient();
    const validatedModel = postDocumentBody.parse(this.model);
    await client.postDocument(validatedModel);
    // Find the created document by name
    const name = this.model.variants && this.model.variants[0]?.name;
    if (!name) {
      throw new Error("Document must have a name");
    }

    this.createdItem = await DocumentTestHelper.findDocument(name);

    if (!this.createdItem) {
      throw new Error(`Failed to find created document with name: ${name}`);
    }
    return this;
  }

  async moveToRecycleBin(): Promise<DocumentBuilder> {
    if (!this.createdItem) {
      throw new Error(
        "No document has been created yet. Cannot move to recycle bin."
      );
    }
    const client = UmbracoManagementClient.getClient();
    await client.putDocumentByIdMoveToRecycleBin(this.createdItem.id);
    return this;
  }

  getId(): string {
    if (!this.createdItem) {
      throw new Error("No document has been created yet");
    }
    return this.createdItem.id;
  }

  getCreatedItem(): CreatedDocumentItem {
    if (!this.createdItem) {
      throw new Error("No document has been created yet");
    }
    return this.createdItem;
  }

  async publish(): Promise<DocumentBuilder> {
    if (!this.createdItem) {
      throw new Error("No document has been created yet. Cannot publish.");
    }
    const client = UmbracoManagementClient.getClient();
    await client.putDocumentByIdPublish(this.createdItem.id, {
      publishSchedules: [{ culture: null }],
    });

    return this;
  }

  async setDomains(
    domains: Array<{ domainName: string; isoCode: string }>,
    defaultIsoCode: string | null = null
  ): Promise<DocumentBuilder> {
    if (!this.createdItem) {
      throw new Error("No document has been created yet. Cannot set domains.");
    }
    const client = UmbracoManagementClient.getClient();
    await client.putDocumentByIdDomains(this.getId(), {
      defaultIsoCode,
      domains,
    });
    return this;
  }

  async setPublicAccess(memberGroupName: string): Promise<this> {
    if (!this.createdItem) {
      throw new Error("No document has been created yet");
    }
    const client = UmbracoManagementClient.getClient();
    await client.postDocumentByIdPublicAccess(
      this.getId(),
      {
        loginDocument: { id: this.getId() },
        errorDocument: { id: this.getId() },
        memberUserNames: [],
        memberGroupNames: [memberGroupName],
      },
      { signal: new AbortController().signal }
    );
    return this;
  }

  async updateName(newName: string): Promise<DocumentBuilder> {
    const client = UmbracoManagementClient.getClient();

    const item = this.createdItem!;
    item.variants[0].name = newName;

    // Tree items carry no values; they are forwarded as-is (undefined) like before.
    await client.putDocumentById(item.id, {
      template: item.template,
      values: item.values!,
      variants: item.variants,
    });

    return this;
  }
}
