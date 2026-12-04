import { logger } from "../../lib/logger.js";
import { renderMarkdown } from "../../lib/markdown.js";
import { readTextFile } from "../../lib/read-text-file.js";
import type { ErrorResponse } from "./real-path-error.js";

export type RenderedMarkdownFile =
  | { readonly ok: true; readonly html: string }
  | ({ readonly ok: false } & ErrorResponse);

/**
 * Reads the Markdown file at `realPath` (already checked to be inside the base
 * directory) and renders it, resolving its relative images against
 * `relativePath`.
 */
export async function renderMarkdownAt(
  realPath: string,
  relativePath: string,
): Promise<RenderedMarkdownFile> {
  const result = await readTextFile(realPath);
  if (!result.ok) {
    if (result.error.type === "file-not-found") {
      return { ok: false, status: 404, message: "File not found" };
    }
    logger.error("Failed to read file:", result.error);
    return { ok: false, status: 500, message: "Internal server error" };
  }
  return { ok: true, html: await renderMarkdown(result.value, relativePath) };
}
