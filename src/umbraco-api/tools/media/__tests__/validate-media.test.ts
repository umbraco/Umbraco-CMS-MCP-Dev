import ValidateMediaTool from "../post/validate-media.js";
import { MediaBuilder } from "./helpers/media-builder.js";
import { MediaTestHelper } from "./helpers/media-test-helper.js";
import { TemporaryFileBuilder } from "../../temporary-file/__tests__/helpers/temporary-file-builder.js";
import {
  createMockRequestHandlerExtra,
  normalizeErrorResponse,
  setupTestEnvironment,
} from "@umbraco-cms/mcp-server-sdk/testing";

const TEST_MEDIA_NAME = "_Test ValidateMedia";

async function buildValidationModel() {
  const tempFileBuilder = await new TemporaryFileBuilder().withExampleFile().create();
  const model = await new MediaBuilder()
    .withName(TEST_MEDIA_NAME)
    .withImageMediaType()
    .withImageValue(tempFileBuilder.getId())
    .build();
  return {
    values: model.values,
    variants: [{ name: TEST_MEDIA_NAME, culture: null, segment: null }],
    id: model.id,
    parent: model.parent ? { id: model.parent.id } : undefined,
    mediaType: model.mediaType,
  };
}

describe("validate-media", () => {
  setupTestEnvironment();

  afterEach(async () => {
    await MediaTestHelper.cleanup(TEST_MEDIA_NAME);
  });

  it("should validate a valid media", async () => {
    const model = await buildValidationModel();
    const result = await ValidateMediaTool.handler(model, createMockRequestHandlerExtra());
    expect(result).toMatchSnapshot();
  });

  it("should handle invalid media model", async () => {
    const invalidModel = {
      values: [],
      variants: [{ name: "", culture: null, segment: null }],
      mediaType: undefined,
    };
    // @ts-expect-error -- deliberately invalid input (missing mediaType) to test validation errors
    const result = await ValidateMediaTool.handler(invalidModel, createMockRequestHandlerExtra());
    expect(normalizeErrorResponse(result)).toMatchSnapshot();
  });
});
