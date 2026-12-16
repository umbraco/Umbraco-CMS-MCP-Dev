import { UmbracoManagementClient } from "@umb-management-client";
import { DocumentBlueprintTreeItemResponseModel } from "@/umbraco-api/schemas/documentBlueprintTreeItemResponseModel.js";
import { postDocumentBlueprintBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { DocumentBlueprintTestHelper } from "./document-blueprint-test-helper.js";
import { CreateDocumentBlueprintRequestModel, DocumentBlueprintResponseModel } from "@/umbraco-api/schemas/index.js";
import { ROOT_DOCUMENT_TYPE_ID } from "../../../../../constants/constants.js";

export class DocumentBlueprintBuilder {
  private model: CreateDocumentBlueprintRequestModel = {
    values: [],
    variants: [],
    documentType: { id: "" },
  };

  private createdItem: DocumentBlueprintTreeItemResponseModel | null = null;

  constructor(name: string) {
    this.model = {
      values: [],
      variants: [
        {
          culture: null,
          segment: null,
          name: name,
        },
      ],
      documentType: {
        id: ROOT_DOCUMENT_TYPE_ID,
      },
    };
  }

  withId(id: string): DocumentBlueprintBuilder {
    this.model.id = id;
    return this;
  }

  withParentId(parentId: string): DocumentBlueprintBuilder {
    this.model.parent = { id: parentId };
    return this;
  }

  withDocumentType(documentTypeId: string): DocumentBlueprintBuilder {
    this.model.documentType.id = documentTypeId;
    return this;
  }

  withValue(
    alias: string,
    value: unknown,
    culture: string | null = null,
    segment: string | null = null
  ): DocumentBlueprintBuilder {
    this.model.values.push({
      culture,
      segment,
      alias,
      value,
    });
    return this;
  }

  withVariant(
    name: string,
    culture: string | null = null,
    segment: string | null = null
  ): DocumentBlueprintBuilder {
    this.model.variants.push({
      culture,
      segment,
      name,
    });
    return this;
  }

  build(): CreateDocumentBlueprintRequestModel {
    return this.model;
  }

  async create(): Promise<DocumentBlueprintBuilder> {
    try {
      const client = UmbracoManagementClient.getClient();
      const validatedModel = postDocumentBlueprintBody.parse(this.model);

      // Create the blueprint
      await client.postDocumentBlueprint(validatedModel);

      // Find the created blueprint by name
      const name = this.model.variants[0].name;
      const createdItem =
        await DocumentBlueprintTestHelper.findDocumentBlueprint(name);

      if (!createdItem) {
        throw new Error(
          `Failed to find created document blueprint with name: ${name}`
        );
      }

      this.createdItem = createdItem;
      return this;
    } catch (error) {
      console.error("Error creating document blueprint:", error);
      throw error;
    }
  }

  getId(): string {
    if (!this.createdItem) {
      throw new Error("No document blueprint has been created yet");
    }
    return this.createdItem.id;
  }

  getItem(): DocumentBlueprintTreeItemResponseModel {
    if (!this.createdItem) {
      throw new Error("No document blueprint has been created yet");
    }
    return this.createdItem;
  }

  static async createFromDocument(
    documentId: string,
    blueprintName: string
  ): Promise<DocumentBlueprintBuilder> {
    try {
      const client = UmbracoManagementClient.getClient();
      const response = await client.postDocumentBlueprintFromDocument({
        document: { id: documentId },
        name: blueprintName
      });

      // Find the created blueprint
      const createdItem = await DocumentBlueprintTestHelper.findDocumentBlueprint(blueprintName);

      if (!createdItem) {
        throw new Error(`Failed to find created document blueprint with name: ${blueprintName}`);
      }

      // Create a builder instance with the created item
      const builder = new DocumentBlueprintBuilder(blueprintName);
      builder.createdItem = createdItem;

      return builder;
    } catch (error) {
      console.error("Error creating document blueprint from document:", error);
      throw error;
    }
  }

  async getScaffold(): Promise<DocumentBlueprintResponseModel> {
    if (!this.createdItem) {
      throw new Error("No document blueprint has been created yet");
    }
    try {
      const client = UmbracoManagementClient.getClient();
      const response = await client.getDocumentBlueprintByIdScaffold(this.createdItem.id);
      return response;
    } catch (error) {
      console.error("Error getting document blueprint scaffold:", error);
      throw error;
    }
  }

  async cleanup(): Promise<void> {
    if (this.createdItem) {
      try {
        const client = UmbracoManagementClient.getClient();
        await client.deleteDocumentBlueprintById(this.createdItem.id);
      } catch (error) {
        console.error("Error cleaning up document blueprint:", error);
      }
    }
  }
}
