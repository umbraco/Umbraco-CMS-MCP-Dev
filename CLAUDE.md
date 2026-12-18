# Umbraco CMS MCP — Repository Conventions (v17 line)

This file is the canonical conventions source for build agents and MCP tooling
on the **v17 LTS branch** (`v17/dev`). The detailed rules live in
`.rulesync/rules/*.md`; this file summarises the build/test/tooling conventions
and points at them.

## Rule references

- `.rulesync/rules/cursor-mcp.md` — MCP development guide (tools, resources, Umbraco API integration)
- `.rulesync/rules/cursor-mcp-testing.md` — testing guide (builders, helpers, snapshot testing)
- `.rulesync/rules/cursor-model-context-provider-typescript.md` — MCP TypeScript SDK reference
- `.rulesync/rules/cursor-project-context.md` — project context and background
- `.rulesync/rules/schema-flattening-addition-for-folders.md` — folder schema flattening notes

## Project layout

- MCP tools live at `src/umbraco-api/tools/`, grouped by entity and REST verb (get/post/put/delete).
- The Orval-generated Umbraco Management API client lives at `src/umbraco-api/api/`.
- The Orval config is `src/umbraco-api/orval/umbraco-api.ts` (wrapped by the root `orval.config.ts`).
- Path aliases: `@/umbraco-api/*` → `src/umbraco-api/api/*`; `@umb-management-client` → `src/umbraco-api/umbraco-management-client.ts`.

## Dependencies

This branch targets the v17 LTS line. The hosted/SDK packages' own version
numbering is independent of the Umbraco major they target — the packages
moved from a `17.0.0-beta.x` line (which stopped publishing at `beta.29`) to
the same `1.0.0-beta.x` line `dev` uses; the Umbraco major this server targets
is tracked separately, in `src/config/umbraco-target.generated.ts`
(`UMBRACO_TARGET_MAJOR`), stamped at `npm run generate` time from the
connected instance:

- `@umbraco-cms/mcp-hosted@^1.0.0-beta.35`
- `@umbraco-cms/mcp-server-sdk@^1.0.0-beta.35`

Do not bump these across a major version of `UMBRACO_TARGET_MAJOR` without
following the upgrade process.

## Releasing: version-bearing files

A release bumps the version in exactly these files. Bump all of them, and nothing else:

- `package.json`: `version`
- `package-lock.json`: `version` and `packages[""].version`
- `server.json`: `version` and `packages[0].version`
- `.claude-plugin/marketplace.json`: `metadata.version` and `plugins[0].version`
- `plugins-server/.claude-plugin/plugin.json`: `version`

Check after bumping: `git grep -nF "<previous version>" -- . ':!**/__snapshots__/**'`
should find nothing.

## Releasing: version numbers follow the Umbraco CMS cadence

Package versions follow the Umbraco CMS release cadence, not strict semver:

- **MAJOR.MINOR track the Umbraco CMS version the line targets.** For example, 17.8.x targets Umbraco 17.8. The minor only changes when the line upgrades to a new CMS minor, and then it matches that minor even if it skips numbers (17.6.x → 17.8.x, 18.1.x → 18.3.x).
- **Everything else ships as a patch.** That includes fixes, new or changed tools, and dependency or SDK range bumps (for example 17.8.x → 17.8.1). On a prerelease line, the patch is the next prerelease number (for example 19.0.0-rc.1 → 19.0.0-rc.2).
- **A patch that contains new tools or dependency bumps is the correct version under this policy**, as long as MAJOR.MINOR still match the targeted CMS minor.

## Build / test / tooling

- `npm run compile` — tsc type-check (safe to run anytime).
- `npm run lint` — ESLint (flat config in `eslint.config.js`; safe to run anytime). CI fails on any lint error.
  `npm run lint:fix` applies auto-fixes. `any` is an error — use generated models, `z.infer`, or `unknown` + narrowing;
  for deliberately invalid test inputs use `// @ts-expect-error -- <reason>`. Unused vars are an error too — delete them, or prefix with `_` when a parameter must stay (e.g. `catch {}` needs no binding).
- `npm run build` — tsup build.
- `npm run generate` — regenerate the Orval client (requires Umbraco running).
- `npm test` — integration/unit suite (requires Umbraco running).
- `npm run test:one -- <path-to-test>` — run a single test file (`--runInBand --forceExit`, no path pattern).
- `npm run test:evals` — eval tests (requires Umbraco running).
- `npm run test:e2e-sdk` — MCP SDK end-to-end tests (requires Umbraco running).
- `npm run test:e2e` — hosted CMS Playwright E2E tests (`tests/cms-hosted-e2e/`, requires Umbraco running).
- `npm run test:all` — full pass: `build` + integration (`test`) + `test:evals`.
- `npm run start:umbraco` — alias of `npm run umbraco:start`; starts the demo-site Umbraco instance.
- `npm run dev:hosted` — run the hosted worker locally (`wrangler dev`).

Jest requires `node --experimental-vm-modules` for ESM support — always use the npm scripts rather than `npx jest`.

## GUID validation: uuid() vs guid()

Umbraco returns GUIDs that are not RFC 4122 compliant (e.g. sequential version IDs like `000005e3-0000-0000-0000-000000000000` or keys like `42d9a83d-5d30-5407-d6d2-be57b1161476`). Zod's `uuid()` enforces RFC 4122 version/variant bits and rejects these, whereas `z.guid()` accepts any `8-4-4-4-12` hex string while still rejecting malformed values (non-hex text, missing dashes, wrong length).

**Rules:**
- **Umbraco keys (input and output schemas)** → always use `z.guid()`. An LLM copies keys from list/get results and passes them back as inputs, so input schemas must accept whatever Umbraco emits.
- **`uuid()`** → only for values that must be strict RFC 4122 UUIDs and never come from Umbraco (no tool currently has one).
- **Generated zod file** → the Orval post-processing hook in `src/umbraco-api/orval/umbraco-api.ts` relaxes `zod.uuid()` to `zod.guid()` after generation.
- **Hand-written tool schemas** → use `z.guid()` for all Umbraco key fields (inputs, outputs, arrays, and nested block keys).

**Tests** (in `src/umbraco-api/tools/__tests__/`):
- `guid-not-uuid.test.ts` — verifies the generated file has no `zod.uuid()` calls and walks all tool input and output schemas to ensure GUID/UUID key fields accept non-RFC 4122 Umbraco GUIDs while rejecting malformed strings
- `output-schema-umbraco-compat.test.ts` — validates all output schemas accept Umbraco-realistic data through the MCP SDK's actual validation pipeline

## Umbraco Test Instance

The test Umbraco instance lives at `demo-site`.

### Starting Umbraco

```bash
npm run start:umbraco   # alias of npm run umbraco:start
```

This starts Umbraco on two ports (both are required):
- **https://localhost:44391** — browser-facing (OAuth authorize, backoffice UI)
- **http://localhost:56472** — server-to-server (token exchange from Cloudflare Workers)

The HTTP port is needed because workerd (Cloudflare Workers runtime) cannot verify self-signed TLS certs. OpenIddict's transport security requirement is disabled in Development mode via `Configure<OpenIddictServerAspNetCoreOptions>` in `Program.cs`.

Do NOT start Umbraco with `--urls` as this overrides the launch settings and only binds one port.

### Stopping Umbraco

```bash
npm run umbraco:stop
```

### Running tests

**Important:** Do NOT run integration tests unless explicitly asked. They require Umbraco running and hit real API endpoints — they are slow, can modify data, and should only be run intentionally.

```bash
# Integration tests (requires Umbraco running) — only when asked
npm run start:umbraco
npm test -- --no-coverage <path-to-test>

# Single test file
npm run test:one -- <path-to-test>

# Full pass (build + integration + evals)
npm run test:all

# Hosted MCP E2E tests (requires Umbraco running) — only when asked
npm run start:umbraco
npm run test:e2e-sdk   # MCP SDK E2E
npm run test:e2e       # hosted CMS Playwright E2E

# Eval tests (requires Umbraco running) — only when asked
npm run test:evals

# Compile check — safe to run anytime
npm run compile

# Lint — safe to run anytime
npm run lint
```

**After changing any code, run `npm run compile` and `npm run lint` and fix all errors before
committing or reporting the task done.** Both run in CI (Test Suite job) and block the PR.

### Test failure workflow

A custom Jest reporter (`jest-failure-reporter.ts`) writes `test-failures.log` after every test run. The file contains the failing suite paths, test names, and first few lines of each error. It is automatically deleted when all tests pass.

- **After a full test run**, always read `test-failures.log` to identify failures rather than scrolling through terminal output.
- **To rerun only the failures**: `npm run test:rerun-failures`
- **To check for flakiness**, rerun failures and compare — if they pass on retry, they were flaky.

### Stale test data

File-based entities (partial views, scripts, stylesheets) live on the filesystem. If tests fail mid-run, stale files can be left behind causing subsequent test failures (duplicate items, wrong tree counts). To reset:

1. Delete stale files from `demo-site/Views/Partials/` and `wwwroot/scripts/`
2. Or recycle the database: change the DB name in `demo-site/appsettings.local.json` and restart Umbraco

When you recycle the database (or otherwise create a new one), always create the MCP API user afterwards — the integration/E2E tests authenticate as that user and will fail with 401 until it exists:

```bash
node scripts/create-api-user.mjs
```

The script is idempotent (it checks for the user first and exits if already present).

## PR / CI workflow

Whenever you create a new PR or push updates to an existing PR, do NOT consider the task done at push time. Watch the CI checks and fix any failures automatically:

1. Open / update the PR.
2. Poll the PR checks until every required check has reported (or until a check has clearly failed).
3. For any failing check, read the failure log, diagnose the root cause, fix it in code or the workflow, and push a new commit.
4. Loop on steps 2-3 until all required checks are green.
5. Only then report the PR as ready for review.

Treat a CI failure the same as a local test failure — it's a real regression that blocks shipping. Don't ask the reviewer to investigate something the logs already explain.
