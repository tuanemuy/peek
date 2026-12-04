import { describe, expect, it } from "vitest";
import { PDF_MAX_FILES } from "../../core/pdf.js";
import { slash } from "../../test-utils/slash-path.js";
import { directoryItemState, pdfMenuItems } from "./pdf-menu.js";

describe("directoryItemState", () => {
  it("disables a directory without Markdown files", () => {
    expect(directoryItemState(0)).toEqual({
      description: "No Markdown files",
      disabled: true,
    });
  });

  it("counts a single file in the singular", () => {
    expect(directoryItemState(1)).toEqual({
      description: "1 Markdown file",
      disabled: false,
    });
  });

  it(`enables a directory with exactly ${PDF_MAX_FILES} files`, () => {
    expect(directoryItemState(PDF_MAX_FILES)).toEqual({
      description: `${PDF_MAX_FILES} Markdown files`,
      disabled: false,
    });
  });

  it(`disables a directory with more than ${PDF_MAX_FILES} files`, () => {
    expect(directoryItemState(PDF_MAX_FILES + 1)).toEqual({
      description: `More than ${PDF_MAX_FILES} Markdown files`,
      disabled: true,
    });
  });
});

describe("pdfMenuItems", () => {
  const directories = [
    { path: null, name: "project", markdownFileCount: 3 },
    { path: slash("site"), name: "site", markdownFileCount: 0 },
  ];

  it("lists the shown file, then each directory with its state", () => {
    const items = pdfMenuItems({
      currentPath: slash("site/index.html"),
      currentName: "index.html",
      contentType: "html",
      directories,
    });

    expect(
      items.map(({ kind, label, description, disabled }) => ({
        kind,
        label,
        description,
        disabled,
      })),
    ).toEqual([
      {
        kind: "file",
        label: "index.html",
        description: "This file",
        disabled: false,
      },
      {
        kind: "directory",
        label: "project",
        description: "3 Markdown files",
        disabled: false,
      },
      {
        kind: "directory",
        label: "site",
        description: "No Markdown files",
        disabled: true,
      },
    ]);
  });

  it("prints an HTML file from its own page and a Markdown file from the print page", () => {
    const html = pdfMenuItems({
      currentPath: slash("site/index.html"),
      currentName: "index.html",
      contentType: "html",
      directories: [],
    });
    const markdown = pdfMenuItems({
      currentPath: slash("docs/a.md"),
      currentName: "a.md",
      contentType: "markdown",
      directories: [],
    });

    expect(html[0]?.request).toEqual({
      url: "/__peek/raw/site/index.html",
      title: "index",
    });
    expect(markdown[0]?.request).toEqual({
      url: "/__peek/print?file=docs%2Fa.md",
      title: "a",
    });
  });

  it("prints each directory under its own name", () => {
    const items = pdfMenuItems({
      currentPath: slash("site/index.html"),
      currentName: "index.html",
      contentType: "html",
      directories,
    });

    expect(items.slice(1).map((item) => item.request)).toEqual([
      { url: "/__peek/print?dir=", title: "project" },
      { url: "/__peek/print?dir=site", title: "site" },
    ]);
  });

  it("gives every item a distinct key", () => {
    const items = pdfMenuItems({
      currentPath: slash("site/index.html"),
      currentName: "index.html",
      contentType: "html",
      directories,
    });
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
  });
});
