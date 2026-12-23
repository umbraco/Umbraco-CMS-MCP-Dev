import { DocumentBuilder } from "./helpers/document-builder.js";
import { DocumentTestHelper } from "./helpers/document-test-helper.js";
import { UserGroupBuilder } from "../../user-group/__tests__/helpers/user-group-builder.js";
import { UserBuilder } from "../../user/__tests__/helpers/user-builder.js";
import { UmbracoManagementClient } from "@umb-management-client";
import { CAPTURE_RAW_HTTP_RESPONSE, type HttpResponse } from "@umbraco-cms/mcp-server-sdk";
import { setupTestEnvironment } from "@umbraco-cms/mcp-server-sdk/testing";
import { ROOT_DOCUMENT_TYPE_ID } from "../../../../constants/constants.js";

/**
 * Regression coverage for https://github.com/umbraco/Umbraco-CMS-MCP-Dev/issues/689:
 *
 * `validate-document` (POST, for *creating* a document) requires Create permission
 * (ActionNew) on the parent node. `validate-document-update` (PUT, for an *existing*
 * document) must only require Update permission (ActionUpdate) on the document
 * itself - a user who can update a document but has no Create permission at all must
 * still get a successful validation response from the new tool, not a 403.
 *
 * The MCP tool itself always calls the Umbraco API as the single configured client
 * identity (the MCP API user, which is an admin), so it can't exercise server-side
 * permission enforcement by itself - the tool's own `enabled` gate only checks the
 * calling user's fallback permissions client-side, it never asks the CMS. To prove
 * the underlying *endpoint* really only requires Update (and not Create), this test
 * creates a second, deliberately under-privileged API user - an "Update" user-group
 * with no Create permission anywhere - and calls the same generated client methods
 * the two validate tools use (`putDocumentByIdValidate` / `postDocumentValidate`),
 * authenticating as that restricted user via a second OAuth client-credentials grant
 * and an overridden Authorization header.
 *
 * No other test in this repo drives a second, deliberately restricted identity
 * end-to-end against a live Umbraco instance this way - see the PR description for
 * this tool for more detail on why this test was built from scratch rather than
 * reusing an established pattern.
 */

// Once an API user's OAuth client credentials have been used to obtain a token,
// Umbraco refuses to hard-delete the user ("CannotDeleteUserWithLoginHistory") - this
// test necessarily logs in as its restricted user, so its identities must be unique
// per run rather than reused/cleaned up, or a second run would collide on a dangling
// user from a previous one.
const RUN_ID = Date.now().toString(36);
const TEST_DOCUMENT_NAME = "_Test ValidateDocumentUpdate Permissions";
const TEST_GROUP_NAME = `_Test ValidateDocumentUpdate Restricted Group ${RUN_ID}`;
const TEST_USER_EMAIL = `test-validate-document-update-restricted-${RUN_ID}@localhost`;
// Umbraco silently prefixes a user's OAuth client id with "umbraco-back-office-"
// unless it already starts with that prefix - request the token using the same
// prefixed id rather than relying on that undocumented behaviour implicitly.
const RESTRICTED_CLIENT_ID = `umbraco-back-office-test-vdu-${RUN_ID}`;
const RESTRICTED_CLIENT_SECRET = `TestClientSecret_VDU_689_${RUN_ID}!`;

async function getAccessTokenForClient(
  clientId: string,
  clientSecret: string
): Promise<string> {
  const baseUrl = process.env.UMBRACO_BASE_URL;
  if (!baseUrl) {
    throw new Error("UMBRACO_BASE_URL is not set");
  }
  const response = await fetch(
    `${baseUrl}/umbraco/management/api/v1/security/back-office/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Token request failed: HTTP ${response.status} ${await response.text()}`
    );
  }
  const data = await response.json();
  if (!data.access_token) {
    throw new Error(
      `Token response did not include access_token: ${JSON.stringify(data)}`
    );
  }
  return data.access_token;
}

describe("validate-document-update - permission enforcement", () => {
  setupTestEnvironment();

  let documentBuilder: DocumentBuilder | undefined;
  let userGroupBuilder: UserGroupBuilder | undefined;
  let userBuilder: UserBuilder | undefined;

  afterAll(async () => {
    // The restricted user necessarily logs in during the test (to obtain its OAuth
    // token), and Umbraco refuses to hard-delete a user with login history - disable
    // it instead so it's left in a harmless, non-functional state rather than failing
    // cleanup every run. Revoke its client credentials first so a disabled-but-still-
    // credentialed account can't authenticate even if disable were ever bypassed.
    if (userBuilder) {
      const client = UmbracoManagementClient.getClient();
      await client.deleteUserByIdClientCredentialsByClientId(
        userBuilder.getId(),
        RESTRICTED_CLIENT_ID
      );
      await client.postUserDisable({ userIds: [{ id: userBuilder.getId() }] });
    }
    if (userGroupBuilder) {
      await userGroupBuilder.cleanup();
    }
    await DocumentTestHelper.cleanup(TEST_DOCUMENT_NAME);
  });

  it("returns success (not 403) for a user with Update but no Create permission, where validate-document would 403", async () => {
    documentBuilder = await new DocumentBuilder()
      .withName(TEST_DOCUMENT_NAME)
      .withRootDocumentType()
      .create();
    const documentId = documentBuilder.getId();

    // A group that can act on any document (documentRootAccess) but whose only
    // granted action is Update - no Create permission anywhere, fallback or
    // otherwise. This mirrors an ordinary "can edit but not create" editor group.
    userGroupBuilder = await new UserGroupBuilder()
      .withName(TEST_GROUP_NAME)
      .withSections(["content"])
      .withDocumentRootAccess(true)
      .withFallbackPermissions(["Umb.Document.Update"])
      .create();

    userBuilder = await new UserBuilder()
      .withName("Test ValidateDocumentUpdate Restricted User")
      .withUserName(TEST_USER_EMAIL)
      .withEmail(TEST_USER_EMAIL)
      .withKind("Api")
      .withUserGroups([userGroupBuilder.getId()])
      .create();

    const adminClient = UmbracoManagementClient.getClient();
    await adminClient.postUserByIdClientCredentials(userBuilder.getId(), {
      clientId: RESTRICTED_CLIENT_ID,
      clientSecret: RESTRICTED_CLIENT_SECRET,
    });

    const restrictedToken = await getAccessTokenForClient(
      RESTRICTED_CLIENT_ID,
      RESTRICTED_CLIENT_SECRET
    );

    // Sanity check: the same restricted user is rejected by the *create* validate
    // endpoint (validate-document's underlying call), which requires Create -
    // confirming the group really has no Create permission and isn't just falling
    // back to some broader access.
    // CAPTURE_RAW_HTTP_RESPONSE makes the client return the raw response, not the typed body.
    const createValidateResponse = (await adminClient.postDocumentValidate(
      {
        values: [],
        variants: [
          { name: "_Test ValidateDocumentUpdate Permissions Child", culture: null, segment: null },
        ],
        documentType: { id: ROOT_DOCUMENT_TYPE_ID },
        parent: { id: documentId },
        template: null,
      },
      {
        ...CAPTURE_RAW_HTTP_RESPONSE,
        headers: { Authorization: `Bearer ${restrictedToken}` },
      }
    )) as unknown as HttpResponse;
    expect(createValidateResponse.status).toBe(403);

    // The actual fix under test: validate-document-update's underlying PUT endpoint
    // must succeed for this same restricted user, since it only checks Update.
    // CAPTURE_RAW_HTTP_RESPONSE makes the client return the raw response, not the typed body.
    const updateValidateResponse = (await adminClient.putDocumentByIdValidate(
      documentId,
      {
        values: [],
        variants: [{ name: TEST_DOCUMENT_NAME, culture: null, segment: null }],
        template: null,
      },
      {
        ...CAPTURE_RAW_HTTP_RESPONSE,
        headers: { Authorization: `Bearer ${restrictedToken}` },
      }
    )) as unknown as HttpResponse;
    expect(updateValidateResponse.status).toBe(200);
  });
});
