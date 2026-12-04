import { describe, expect, it } from "vitest";
import { PDF_MAX_FILES } from "../../core/pdf.js";
import { directoryItemState } from "./pdf-menu.js";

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
