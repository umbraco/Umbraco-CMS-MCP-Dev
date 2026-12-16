import { UmbracoManagementClient } from "@umb-management-client";
import {
  CreateDocumentTypeRequestModel,
  CompositionTypeModel,
  CreateDocumentTypePropertyTypeRequestModel,
  DocumentTypeTreeItemResponseModel,
} from "@/umbraco-api/schemas/index.js";
import { postDocumentTypeBody } from "@/umbraco-api/umbracoManagementAPI.zod.js";
import { DocumentTypeTestHelper } from "./document-type-test-helper.js";

export class DocumentTypeBuilder {
  private model: CreateDocumentTypeRequestModel = {
    alias: "",
    name: "",
    icon: "icon-document",
    allowedAsRoot: false,
    allowedInLibrary: true,
    variesByCulture: false,
    variesBySegment: false,
    isElement: false,
    properties: [],
    containers: [],
    allowedTemplates: [],
    cleanup: {
      preventCleanup: false,
    },
    allowedDocumentTypes: [],
    compositions: [],
  };

  private createdItem: DocumentTypeTreeItemResponseModel | null = null;

  withName(name: string): DocumentTypeBuilder {
    this.model.name = name;
    this.model.alias = name.toLowerCase().replace(/\s+/g, "");
    return this;
  }

  withAlias(alias: string): DocumentTypeBuilder {
    this.model.alias = alias;
    return this;
  }

  withDescription(description: string): DocumentTypeBuilder {
    this.model.description = description;
    return this;
  }

  withIcon(icon: string): DocumentTypeBuilder {
    this.model.icon = icon;
    return this;
  }

  allowAsRoot(allow: boolean = true): DocumentTypeBuilder {
    this.model.allowedAsRoot = allow;
    return this;
  }

  variesByCulture(varies: boolean = true): DocumentTypeBuilder {
    this.model.variesByCulture = varies;
    return this;
  }

  variesBySegment(varies: boolean = true): DocumentTypeBuilder {
    this.model.variesBySegment = varies;
    return this;
  }

  asElement(isElement: boolean = true): DocumentTypeBuilder {
    this.model.isElement = isElement;
    return this;
  }

  withParentId(parentId: string): DocumentTypeBuilder {
    this.model.parent = { id: parentId };
    return this;
  }

  withAllowedTemplate(templateId: string): DocumentTypeBuilder {
    this.model.allowedTemplates.push({ id: templateId });
    return this;
  }

  withDefaultTemplate(templateId: string): DocumentTypeBuilder {
    this.model.defaultTemplate = { id: templateId };
    return this;
  }

  withAllowedDocumentType(
    contentTypeId: string,
    sortOrder: number = 0
  ): DocumentTypeBuilder {
    this.model.allowedDocumentTypes.push({
      documentType: { id: contentTypeId },
      sortOrder,
    });
    return this;
  }

  withComposition(
    contentTypeId: string,
    compositionType: CompositionTypeModel = CompositionTypeModel.Composition
  ): DocumentTypeBuilder {
    this.model.compositions.push({
      documentType: { id: contentTypeId },
      compositionType,
    });
    return this;
  }

  withProperty(
    alias: string,
    name: string,
    dataTypeId: string,
    options?: {
      description?: string;
      variesByCulture?: boolean;
      variesBySegment?: boolean;
      mandatory?: boolean;
      mandatoryMessage?: string;
      validationRegEx?: string;
      validationRegExMessage?: string;
      sortOrder?: number;
      container?: string;
    }
  ): DocumentTypeBuilder {
    const property: CreateDocumentTypePropertyTypeRequestModel = {
      id: crypto.randomUUID(),
      sortOrder: options?.sortOrder ?? this.model.properties.length,
      alias,
      name,
      description: options?.description ?? null,
      dataType: { id: dataTypeId },
      variesByCulture: options?.variesByCulture ?? false,
      variesBySegment: options?.variesBySegment ?? false,
      validation: {
        mandatory: options?.mandatory ?? false,
        mandatoryMessage: options?.mandatoryMessage ?? null,
        regEx: options?.validationRegEx ?? null,
        regExMessage: options?.validationRegExMessage ?? null,
      },
      appearance: {
        labelOnTop: false,
      },
    };

    //There always needs to be a container, even if it's not specified
    const containerName = options?.container ?? "Content";
    let container = this.model.containers.find(
      (container) => container.id === containerName
    );
    if (!container) {
      container = {
        id: crypto.randomUUID(),
        sortOrder: 0,
        name: containerName,
        type: "Group",
      };
      this.model.containers.push(container);
    }
    if (container !== undefined) {
      property.container = { id: container.id };
    }

    this.model.properties.push(property);
    return this;
  }

  build(): CreateDocumentTypeRequestModel {
    return this.model;
  }

  async create(): Promise<DocumentTypeBuilder> {
    if (!this.model.name || !this.model.alias) {
      throw new Error("Name and alias are required");
    }

    const client = UmbracoManagementClient.getClient();
    const validatedModel = postDocumentTypeBody.parse(this.model);

    // Create the document type
    await client.postDocumentType(validatedModel);

    // Find the created document type by name
    const name = this.model.name;
    const createdItem = await DocumentTypeTestHelper.findDocumentType(name);
    if (!createdItem) {
      throw new Error(
        `Failed to find created document type with name: ${name}`
      );
    }

    this.createdItem = createdItem;
    return this;
  }

  getId(): string {
    if (!this.createdItem) {
      throw new Error("No document type has been created yet");
    }
    return this.createdItem.id;
  }

  getCreatedItem(): DocumentTypeTreeItemResponseModel {
    if (!this.createdItem) {
      throw new Error("No document type has been created yet");
    }
    return this.createdItem;
  }

  async update(): Promise<DocumentTypeBuilder> {
    if (!this.createdItem || !this.createdItem.id) {
      throw new Error("No document type has been created yet to update");
    }
    const client = UmbracoManagementClient.getClient();
    // The update endpoint expects the model and the id
    await client.putDocumentTypeById(this.createdItem.id, this.model);
    // Refresh the createdItem
    const updatedItem = await DocumentTypeTestHelper.findDocumentType(
      this.model.name
    );
    if (!updatedItem) {
      throw new Error(
        `Failed to find updated document type with name: ${this.model.name}`
      );
    }
    this.createdItem = updatedItem;
    return this;
  }
}
