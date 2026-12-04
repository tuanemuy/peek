import { describe, expect, it } from "vitest";
import { slash } from "../test-utils/slash-path.js";
import type { FileTreeNode } from "./file-tree.js";
import {
  directoryMarkdownFiles,
  directoryName,
  directoryPdfEntries,
  directoryPdfStatus,
  directoryPrintRequest,
  filePdfTitle,
  filePrintRequest,
  PDF_MAX_FILES,
} from "./pdf.js";

function file(path: string): FileTreeNode {
  return {
    name: path.slice(path.lastIndexOf("/") + 1),
    path: slash(path),
    type: "file",
  };
}

function dir(path: string, children: readonly FileTreeNode[]): FileTreeNode {
  return {
    name: path.slice(path.lastIndexOf("/") + 1),
    path: slash(path),
    type: "directory",
    children,
  };
}

// The order buildFileTree produces: directories first, then files, by name.
const tree: readonly FileTreeNode[] = [
  dir("docs", [
    dir("docs/api", [file("docs/api/ref.md")]),
    dir("docs/site", [file("docs/site/index.html")]),
    file("docs/guide.md"),
    file("docs/page.htm"),
  ]),
  file("README.md"),
  file("index.html"),
];

describe("filePdfTitle", () => {
  it.each([
    ["README.md", "README"],
    ["docs/guide.md", "guide"],
    ["site/index.html", "index"],
    ["page.htm", "page"],
    ["v1.2.md", "v1.2"],
    ["LICENSE", "LICENSE"],
  ])("titles %s as %s", (path, title) => {
    expect(filePdfTitle(path)).toBe(title);
  });
});

describe("directoryName", () => {
  it("names the browsed directory after the root name", () => {
    expect(directoryName(null, "project")).toBe("project");
  });

  it("names a directory after its last segment", () => {
    expect(directoryName(slash("docs/api"), "project")).toBe("api");
  });
});

describe("directoryPdfStatus", () => {
  it.each([
    [0, "empty"],
    [1, "ok"],
    [PDF_MAX_FILES, "ok"],
    [PDF_MAX_FILES + 1, "too-many"],
  ] as const)("is %s for %i files", (count, status) => {
    expect(directoryPdfStatus(count)).toBe(status);
  });
});

describe("directoryMarkdownFiles", () => {
  it("lists the Markdown files of the whole tree in tree order", () => {
    expect(directoryMarkdownFiles(tree, null)).toEqual([
      "docs/api/ref.md",
      "docs/guide.md",
      "README.md",
    ]);
  });

  it("lists only the files under a nested directory", () => {
    expect(directoryMarkdownFiles(tree, slash("docs/api"))).toEqual([
      "docs/api/ref.md",
    ]);
  });

  it("returns an empty list for a directory without Markdown files", () => {
    expect(directoryMarkdownFiles(tree, slash("docs/site"))).toEqual([]);
  });

  it("returns undefined for a directory the tree does not have", () => {
    expect(directoryMarkdownFiles(tree, slash("missing"))).toBeUndefined();
    expect(directoryMarkdownFiles(tree, slash("README.md"))).toBeUndefined();
    expect(directoryMarkdownFiles(tree, slash("doc"))).toBeUndefined();
  });
});

describe("directoryPdfEntries", () => {
  it("lists the root, then each directory containing the file, outermost first", () => {
    expect(
      directoryPdfEntries(tree, slash("docs/api/ref.md"), "project"),
    ).toEqual([
      { path: null, name: "project", markdownFileCount: 3 },
      { path: "docs", name: "docs", markdownFileCount: 2 },
      { path: "docs/api", name: "api", markdownFileCount: 1 },
    ]);
  });

  it("lists only the root for a file at the top level", () => {
    expect(directoryPdfEntries(tree, slash("README.md"), "project")).toEqual([
      { path: null, name: "project", markdownFileCount: 3 },
    ]);
  });

  it("lists only the directories in the tree for a file outside it", () => {
    // e.g. docs/ignored/ is excluded by .gitignore but the file is shown.
    expect(
      directoryPdfEntries(tree, slash("docs/ignored/a.md"), "project"),
    ).toEqual([
      { path: null, name: "project", markdownFileCount: 3 },
      { path: "docs", name: "docs", markdownFileCount: 2 },
    ]);
  });
});

describe("filePrintRequest", () => {
  it("prints a Markdown file from the print page", () => {
    expect(filePrintRequest(slash("my docs/a b.md"), "markdown")).toEqual({
      url: "/__peek/print?file=my%20docs%2Fa%20b.md",
      title: "a b",
    });
  });

  it("prints an HTML file from its own page", () => {
    expect(filePrintRequest(slash("site/index.html"), "html")).toEqual({
      url: "/__peek/raw/site/index.html",
      title: "index",
    });
  });
});

describe("directoryPrintRequest", () => {
  it("prints the browsed directory with an empty dir parameter", () => {
    expect(
      directoryPrintRequest({
        path: null,
        name: "project",
        markdownFileCount: 1,
      }),
    ).toEqual({ url: "/__peek/print?dir=", title: "project" });
  });

  it("prints a nested directory by its path", () => {
    expect(
      directoryPrintRequest({
        path: slash("docs/api"),
        name: "api",
        markdownFileCount: 1,
      }),
    ).toEqual({ url: "/__peek/print?dir=docs%2Fapi", title: "api" });
  });
});
