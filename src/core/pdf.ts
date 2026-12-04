import {
  type ContentType,
  getContentType,
  getExtension,
} from "./content-type.js";
import { type FileTreeNode, findAncestorPaths } from "./file-tree.js";
import type { SlashPath } from "./slash-path.js";
import { printDirectoryUrl, printFileUrl, rawFileUrl } from "./url.js";

/** Most Markdown files a directory PDF may hold. */
export const PDF_MAX_FILES = 200;

/**
 * A directory of the file tree, by its path. `null` is the browsed directory
 * itself, which has no path of its own.
 */
export type DirectoryPath = SlashPath | null;

export type DirectoryPdfStatus = "ok" | "empty" | "too-many";

export type DirectoryPdfEntry = {
  readonly path: DirectoryPath;
  readonly name: string;
  readonly markdownFileCount: number;
};

/**
 * Title of the document printed for a single file. Browsers name a PDF saved
 * from the print dialog after the document title, so `README.md` gives
 * `README.pdf`.
 */
export function filePdfTitle(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const extension = getExtension(name);
  return extension === "" ? name : name.slice(0, -extension.length);
}

/**
 * Name of a directory, which also titles its PDF. The browsed directory goes
 * by `rootName`.
 */
export function directoryName(path: DirectoryPath, rootName: string): string {
  return path === null ? rootName : path.slice(path.lastIndexOf("/") + 1);
}

export function directoryPdfStatus(fileCount: number): DirectoryPdfStatus {
  if (fileCount === 0) return "empty";
  if (fileCount > PDF_MAX_FILES) return "too-many";
  return "ok";
}

function collectMarkdownFiles(nodes: readonly FileTreeNode[]): SlashPath[] {
  return nodes.flatMap((node) => {
    if (node.type === "directory") {
      return collectMarkdownFiles(node.children ?? []);
    }
    return getContentType(node.path) === "markdown" ? [node.path] : [];
  });
}

function findDirectoryChildren(
  nodes: readonly FileTreeNode[],
  path: SlashPath,
): readonly FileTreeNode[] | undefined {
  for (const node of nodes) {
    if (node.type !== "directory") continue;
    if (node.path === path) return node.children ?? [];
    if (path.startsWith(`${node.path}/`)) {
      return findDirectoryChildren(node.children ?? [], path);
    }
  }
  return undefined;
}

/**
 * The Markdown files under `directory`, in the order the file tree lists them,
 * or `undefined` when the tree has no such directory. The tree already leaves
 * out what `.gitignore` excludes.
 */
export function directoryMarkdownFiles(
  tree: readonly FileTreeNode[],
  directory: DirectoryPath,
): readonly SlashPath[] | undefined {
  const children =
    directory === null ? tree : findDirectoryChildren(tree, directory);
  return children && collectMarkdownFiles(children);
}

function directoryEntry(
  tree: readonly FileTreeNode[],
  path: DirectoryPath,
  rootName: string,
): DirectoryPdfEntry {
  return {
    path,
    name: directoryName(path, rootName),
    markdownFileCount: directoryMarkdownFiles(tree, path)?.length ?? 0,
  };
}

/**
 * The directories that can be saved as one PDF while `currentPath` is shown:
 * the browsed directory, then each directory containing `currentPath`,
 * outermost first.
 */
export function directoryPdfEntries(
  tree: readonly FileTreeNode[],
  currentPath: SlashPath,
  rootName: string,
): readonly DirectoryPdfEntry[] {
  return [
    directoryEntry(tree, null, rootName),
    ...findAncestorPaths(tree, currentPath).map((path) =>
      directoryEntry(tree, path, rootName),
    ),
  ];
}

/** A page to open and print, and the title its PDF is saved under. */
export type PrintRequest = {
  readonly url: string;
  readonly title: string;
};

/**
 * An HTML file is printed from its own page, so that it comes out whole and
 * as it styles itself; a Markdown file from the print page.
 */
export function filePrintRequest(
  path: SlashPath,
  contentType: ContentType,
): PrintRequest {
  return {
    url: contentType === "html" ? rawFileUrl(path) : printFileUrl(path),
    title: filePdfTitle(path),
  };
}

export function directoryPrintRequest(entry: DirectoryPdfEntry): PrintRequest {
  return { url: printDirectoryUrl(entry.path), title: entry.name };
}
