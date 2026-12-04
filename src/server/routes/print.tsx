import { Hono } from "hono";
import { getContentType } from "../../core/content-type.js";
import { isRelativePathWithinBase, toSlashPath } from "../../core/path.js";
import {
  type DirectoryPath,
  directoryMarkdownFiles,
  directoryName,
  directoryPdfStatus,
  filePdfTitle,
  PDF_MAX_FILES,
} from "../../core/pdf.js";
import { PRINT_PAGE_PATH } from "../../core/url.js";
import type { FileTreeCache } from "../../lib/file-tree-cache.js";
import { logger } from "../../lib/logger.js";
import { realPathWithinBase } from "../../lib/real-path.js";
import type { ResolvedStyles } from "../../lib/styles.js";
import { renderPrintDocument } from "../renderer/print-document.js";
import { directoryTitle } from "./directory.js";
import { renderMarkdownAt } from "./markdown-file.js";
import {
  type ErrorResponse,
  realPathErrorResponse,
} from "./real-path-error.js";

type PrintError = {
  readonly status: ErrorResponse["status"] | 415 | 422;
  readonly message: string;
};

type PrintPage =
  | {
      readonly ok: true;
      readonly title: string;
      readonly contents: readonly string[];
    }
  | ({ readonly ok: false } & PrintError);

async function renderMarkdownFile(
  dirPath: string,
  relativePath: string,
): Promise<{ ok: true; html: string } | ({ ok: false } & PrintError)> {
  const realPath = await realPathWithinBase(dirPath, relativePath);
  if (!realPath.ok) {
    return { ok: false, ...realPathErrorResponse(realPath.error) };
  }
  return renderMarkdownAt(realPath.value, relativePath);
}

async function filePrintPage(
  dirPath: string,
  relativePath: string,
): Promise<PrintPage> {
  if (!isRelativePathWithinBase(dirPath, relativePath)) {
    return { ok: false, status: 403, message: "Forbidden" };
  }
  if (getContentType(relativePath) !== "markdown") {
    return { ok: false, status: 415, message: "Unsupported file type" };
  }
  const rendered = await renderMarkdownFile(dirPath, relativePath);
  if (!rendered.ok) return rendered;
  return {
    ok: true,
    title: filePdfTitle(relativePath),
    contents: [rendered.html],
  };
}

async function directoryPrintPage(
  dirPath: string,
  treeCache: FileTreeCache,
  directory: DirectoryPath,
): Promise<PrintPage> {
  const tree = await treeCache.get();
  if (!tree.ok) {
    logger.error("Failed to build file tree:", tree.error);
    return { ok: false, status: 500, message: "Internal server error" };
  }
  const files = directoryMarkdownFiles(tree.value, directory);
  if (!files) {
    return { ok: false, status: 404, message: "Directory not found" };
  }
  switch (directoryPdfStatus(files.length)) {
    case "empty":
      return {
        ok: false,
        status: 404,
        message: "No Markdown files in this directory",
      };
    case "too-many":
      return {
        ok: false,
        status: 422,
        message: `Too many Markdown files: ${files.length} (limit ${PDF_MAX_FILES})`,
      };
    case "ok":
      break;
  }

  const contents: string[] = [];
  for (const rendered of await Promise.all(
    files.map((file) => renderMarkdownFile(dirPath, file)),
  )) {
    // A file removed since the tree was built fails the whole PDF, rather
    // than leaving it silently incomplete.
    if (!rendered.ok) return rendered;
    contents.push(rendered.html);
  }
  return {
    ok: true,
    title: directoryName(directory, directoryTitle(dirPath)),
    contents,
  };
}

/**
 * Serves the page that the browser prints as a PDF: one Markdown file
 * (`?file=<path>`), or every Markdown file under a directory in file tree
 * order (`?dir=<path>`, empty for the browsed directory itself).
 */
export function createPrintRoutes(
  dirPath: string,
  styles: ResolvedStyles,
  treeCache: FileTreeCache,
): Hono {
  const app = new Hono();

  app.get(PRINT_PAGE_PATH, async (c) => {
    const file = c.req.query("file");
    const dir = c.req.query("dir");
    if ((file === undefined) === (dir === undefined)) {
      return c.text("Specify either file or dir", 400);
    }
    const page =
      file !== undefined
        ? await filePrintPage(dirPath, file)
        : await directoryPrintPage(
            dirPath,
            treeCache,
            dir ? toSlashPath(dir) : null,
          );
    if (!page.ok) {
      return c.text(page.message, page.status);
    }
    return c.html(
      renderPrintDocument({
        title: page.title,
        styles,
        contents: page.contents,
      }),
    );
  });

  return app;
}
