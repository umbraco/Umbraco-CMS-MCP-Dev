import { describe, it } from "@jest/globals";
import { setupConsoleMock, runScenarioTest } from "@umbraco-cms/mcp-server-sdk/evals";
import "./helpers/e2e-setup.js";

const COPY_BLOCK_TOOLS = [
  "get-document-root",
  "get-document-children",
  "get-document-by-id",
  "create-document-block",
  "update-block-property",
  "delete-document-block"
] as const;

describe("copy-document-block eval tests", () => {
  setupConsoleMock();

  // The flow behind #787: copy a block by passing its values back to create-document-block,
  // then edit the copy by its new contentKey. Nested blocks in the copied values get fresh keys,
  // so the edit can only reach the copy.
  it("should copy a block, edit only the copy, and remove it again",
    runScenarioTest({
      prompt: `Complete these tasks in order:
- Get the root document of Umbraco
- Find the 'Blogs' document under the root node
- Find an existing blog post document under 'Blogs'
- Look at the 'mainContent' property which contains a BlockList, and pick its first block: note its contentKey, its contentTypeKey, and its property values
- Copy that block with create-document-block: same contentTypeKey, the same property values, placed directly after the original
- Using the contentKey returned for the copy, change the copy's 'title' property to "_Copied Block by MCP" with update-block-property
- Read the document back and confirm the copy has the new title and the original block's title is unchanged
- Delete the copy with delete-document-block so the document is as it was
- When done, say 'The copy document block workflow has completed successfully'`,
      tools: COPY_BLOCK_TOOLS,
      requiredTools: ["create-document-block", "update-block-property", "delete-document-block", "get-document-by-id"],
      successPattern: "copy document block workflow has completed successfully",
      options: { maxTurns: 20 }
    }),
    240000
  );
});
