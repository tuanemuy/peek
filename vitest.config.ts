import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "css-raw-text",
      enforce: "pre",
      resolveId(source, importer) {
        // Modules restored from Vitest's fsModuleCache import the ids below as
        // root-relative URLs, and no file exists there for Vite to resolve.
        if (
          source.endsWith(".css.js") &&
          !existsSync(source.slice(0, -".js".length))
        ) {
          return resolve(this.environment.config.root, `.${source}`);
        }
        const cssSource = source.replace(/\?inline$/, "");
        if (
          cssSource.endsWith(".css") &&
          importer &&
          !cssSource.includes("node_modules")
        ) {
          const importerDir = importer.startsWith("file://")
            ? dirname(fileURLToPath(importer))
            : dirname(importer);
          const resolved = resolve(importerDir, cssSource);
          return `${resolved}.js`;
        }
      },
      load(id) {
        if (id.endsWith(".css.js")) {
          const cssPath = id.slice(0, -".js".length);
          const content = readFileSync(cssPath, "utf-8");
          return `export default ${JSON.stringify(content)};`;
        }
      },
    },
  ],
  test: {
    exclude: ["**/node_modules/**", "**/.direnv/**"],
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      exclude: [
        "**/node_modules/**",
        "**/.direnv/**",
        "**/dist/**",
        "**/scripts/**",
        "**/*.config.*",
        "**/*.test.*",
        "**/*.spec.*",
      ],
    },
  },
});
