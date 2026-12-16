// @ts-check
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "node_modules/",
      "dist/",
      "build/",
      "coverage/",
      "demo-site/",
      "demo-site-template/",
      ".wrangler/",
      ".worktrees/",
      ".claude/",
      "**/__snapshots__/",
      // Orval-generated Umbraco Management API client
      "src/umbraco-api/api/",
      "src/config/umbraco-target.generated.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node },
    },
    rules: {
      // The codebase predates linting and uses `any` widely; surface it
      // without failing the build. Tighten to "error" as usage is cleaned up.
      "@typescript-eslint/no-explicit-any": "warn",
      // `ToolDefinition<{}, ...>` is the established type for tools with no input.
      "@typescript-eslint/no-empty-object-type": ["error", { allowObjectTypes: "always" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["**/__tests__/**", "**/*.test.ts", "tests/**", "jest*.ts"],
    languageOptions: { globals: { ...globals.jest } },
  },
);
