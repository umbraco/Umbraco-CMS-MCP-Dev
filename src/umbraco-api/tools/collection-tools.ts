import type { ToolCollectionExport } from "@umbraco-cms/mcp-server-sdk";

/**
 * The array of tools a collection returns. Derived from the SDK's own
 * `ToolCollectionExport` contract, so collections can hold tools with
 * different input/output shapes without spelling out `ToolDefinition<any, any>`.
 */
export type CollectionTools = ReturnType<ToolCollectionExport["tools"]>;
