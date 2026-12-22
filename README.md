# Umbraco MCP ![GitHub License](https://img.shields.io/github/license/umbraco/Umbraco-CMS-MCP-Dev?style=plastic&link=https%3A%2F%2Fgithub.com%2Fumbraco%2FUmbraco-CMS-MCP-Dev%2Fblob%2Fmain%2FLICENSE)

An MCP (Model Context Protocol) server for [Umbraco CMS](https://umbraco.com/) that unlocks AI-powered content management. It provides comprehensive access to the Umbraco Management API, enabling your AI agent to perform back office tasks through natural conversation - freeing you from the UI and making complex, repetitive workflows that would be tedious or impossible manually become effortless.

## Intro

The MCP server authenticates using an Umbraco API user, ensuring secure, permission-based access to the Umbraco Management API. This means you maintain complete control over what your AI agent can do through Umbraco's standard user permission system - no special security model required.

## Quick Start

**Requirements:** Node.js 22.23.4+, 24.22.1+ or 26.12.1+. Earlier releases are affected by [CVE-2026-111497](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) (Brotli decoder out-of-bounds write), which Node's built-in `fetch` reaches when it decompresses a Brotli response from Umbraco. Upgrading Node.js is the only fix. Check your version with `node --version`.

### 1. Create an Umbraco API User

First, create an Umbraco API user with appropriate permissions. You can find instructions in [Umbraco's documentation](https://docs.umbraco.com/umbraco-cms/fundamentals/data/users/api-users).

### 2. Install in Claude Desktop

Download and install the [Claude Desktop app](https://claude.ai/download), then add the MCP server to your configuration:

1. Open Claude Desktop Settings > Developer > Edit Config
2. Add this configuration to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "umbraco-mcp": {
      "command": "npx",
      "args": ["@umbraco-cms/mcp-dev@17"],
      "env": {
        "NODE_TLS_REJECT_UNAUTHORIZED": "0",
        "UMBRACO_CLIENT_ID": "your-api-user-id",
        "UMBRACO_CLIENT_SECRET": "your-api-secret",
        "UMBRACO_BASE_URL": "https://localhost:{port}",
        "UMBRACO_INCLUDE_TOOL_COLLECTIONS": "document,media,document-type,data-type"
      }
    }
  }
}
```

3. Fully restart Claude Desktop (including in the system tray on Windows)

> **Tip:** Pin `@umbraco-cms/mcp-dev` to your site's Umbraco major (e.g. `@17` above, or `@18` for an Umbraco 18.x site) rather than `@latest`. Tool schemas track the Management API of the package's own major, so a mismatched major can fail confusingly mid-task once a tool's shape has drifted. The server checks the connected site's version on startup and warns on a mismatch, but pinning avoids it altogether.

> **Chaining from another MCP server:** a parent server that runs `@umbraco-cms/mcp-dev` as a chained subprocess and runs its own Umbraco-major check can set `UMBRACO_MCP_PARENT_CHECKED_MAJOR` in the child's env (build it with `chainedVersionCheckEnv()` from `@umbraco-cms/mcp-server-sdk`). When it names the major mcp-dev checks against (the package's own major, or `UMBRACO_EXPECTED_MAJOR` if you set it), mcp-dev skips its own check, so a mismatch is only reported once. A value for a different major is ignored. Only set it from a parent server that has checked the same Umbraco instance. Setting it by hand to silence the warning isn't supported.

> **Larger base64 uploads:** `create-media` rejects `sourceType: "base64"` payloads over 10 KiB decoded by default, so a model that types base64 out by hand can't save a truncated or thumbnail file. If your callers send real file bytes (for example an app or page that calls the tool directly), raise the limit with `UMBRACO_BASE64_MAX_KB` (or `--umbraco-base64-max-kb`), a whole number of KiB, e.g. `5120` for 5 MiB. On the hosted Worker, set it under `[vars]` in `wrangler.toml` (quoted or unquoted, e.g. `UMBRACO_BASE64_MAX_KB = "5120"`). Base64 sent by a model costs output tokens for every character, so prefer `url` or `file` for model-driven uploads. Raising the limit also makes `create-media-multiple` offer `sourceType: "base64"` for batch uploads; a batch's combined decoded size shares the same limit, not a per-file multiple of it, so a batch of several files must still fit under that one ceiling.

## Documentation

For complete installation instructions, configuration options, tool listings, and usage examples, see the full documentation:

**[Umbraco MCP Documentation](https://docs.umbraco.com/umbraco-developer-mcp)**

## Hosted Deployment

The Cloudflare Worker entry point (`src/worker.ts`) supports two deployment modes, selected at request time by the `@umbraco-cms/mcp-hosted` library:

- **Single-tenant** (default) — the worker authenticates against the `UMBRACO_BASE_URL` configured in `wrangler.toml`. This is the existing behavior and requires no extra configuration.
- **Multi-tenant Umbraco Cloud** — set `UMBRACO_CLOUD_ROUTING_ENABLED = "true"` under `[vars]` in `wrangler.toml`. Requests to `/at/{alias}/...` resolve the upstream Umbraco Cloud project for `{alias}` and issue access tokens scoped to that resource per the MCP resource-indicator spec. Each Umbraco Cloud project served by the worker must register an OpenIddict client with id `umbraco-cms-developer-mcp-hosted`.

`siteRouting` is wired unconditionally; the per-request toggle is the env var.

## Contributing with AI Tools

This project is optimized for development with AI coding assistants. We provide instruction files for popular AI tools to help maintain consistency with our established patterns and testing standards.

### Using rulesync

The project includes rulesync configuration files that can automatically generate instruction files for 19+ AI development tools. Generate configuration files for your preferred AI tools:

```bash
# Generate only for Claude Code
npx rulesync generate --claudecode

# Generate only for Cursor
npx rulesync generate --cursor

# Generate only for Vs Code Copilot
npx rulesync generate --copilot
```

### Other AI Tools

rulesync supports 19+ AI development tools including GitHub Copilot, Cline, Aider, and more. Check the [rulesync repository](https://github.com/dyoshikawa/rulesync) for the complete list of supported tools.

The instruction files cover:
- MCP development patterns and conventions
- TypeScript implementation guidelines
- Comprehensive testing standards with builders and helpers
- Project-specific context and architecture
- API integration patterns with Umbraco Management API
