import { describe, it } from "@jest/globals";
import { setupConsoleMock, runScenarioTest } from "@umbraco-cms/mcp-server-sdk/evals";
import "./helpers/e2e-setup.js";

const MOVE_BLOCK_TOOLS = [
  "get-document-root",
  "get-document-children",
  "get-document-by-id",
  "move-document-block"
] as const;

describe("move-document-block eval tests", () => {
  setupConsoleMock();

  it("should reorder a block and restore its position",
    runScenarioTest({
      prompt: `Complete these tasks in order:
- Get the root document of Umbraco
- Find the 'Blogs' document under the root node
- Find an existing blog post document under 'Blogs'
- Look at the 'mainContent' property which contains a BlockList, and note the order of the blocks (their contentKeys in the layout)
- Move the first block to the last position using move-document-block
- Check the blockOrder returned by the tool to confirm the move
- Move the same block back to the first position so the original order is restored
- When done, say 'The move document block workflow has completed successfully'`,
      tools: MOVE_BLOCK_TOOLS,
      requiredTools: ["move-document-block", "get-document-by-id"],
      successPattern: "move document block workflow has completed successfully",
      options: { maxTurns: 15 }
    }),
    180000
  );
});
