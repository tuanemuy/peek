import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PDF_MAX_FILES } from "../../core/pdf.js";
import { createFileTreeCache } from "../../lib/file-tree-cache.js";
import { initMarkdown } from "../../lib/markdown.js";
import { createPrintRoutes } from "./print.js";

const testDir = join(import.meta.dirname, "__test_fixture_print__");
const outsideDir = join(import.meta.dirname, "__test_fixture_print_outside__");
// Kept apart so that the browsed directory of testDir stays under the limit.
const limitDir = join(import.meta.dirname, "__test_fixture_print_limit__");
const CUSTOM_CSS = ".markdown-body { --peek-custom: 1; }";

function write(path: string, content: string, base = testDir): void {
  mkdirSync(join(base, path, ".."), { recursive: true });
  writeFileSync(join(base, path), content);
}

beforeAll(async () => {
  mkdirSync(testDir, { recursive: true });
  mkdirSync(outsideDir, { recursive: true });
  write(".gitignore", "ignored/\nsecret.md\n");
  write(
    "README.md",
    "# Readme\n\n- [x] done\n\n```ts\nconst a = 1;\n```\n\n![logo](img/logo.png)\n",
  );
  write("docs/guide.md", "# Guide");
  write("docs/api/ref.md", "# Reference");
  write("docs/page.html", "<h1>Html Page</h1>");
  write("ignored/hidden.md", "# Hidden");
  write("secret.md", "# Secret");
  write("site/index.html", "<h1>Only Html</h1>");
  for (let i = 0; i < PDF_MAX_FILES; i++) {
    const name = `${String(i).padStart(3, "0")}.md`;
    write(`exact/${name}`, `# Exact ${i}`, limitDir);
  }
  // exact/ holds the limit; this one file takes the browsed directory past it.
  write("extra.md", "# Extra", limitDir);
  writeFileSync(join(outsideDir, "outside.md"), "# Outside");
  symlinkSync(join(outsideDir, "outside.md"), join(testDir, "escape.md"));
  await initMarkdown();
});

afterAll(() => {
  rmSync(testDir, { recursive: true, force: true });
  rmSync(outsideDir, { recursive: true, force: true });
  rmSync(limitDir, { recursive: true, force: true });
});

function createApp() {
  return createPrintRoutes(
    testDir,
    { contentCss: CUSTOM_CSS },
    createFileTreeCache(testDir),
  );
}

function createLimitApp() {
  return createPrintRoutes(
    limitDir,
    { contentCss: "" },
    createFileTreeCache(limitDir),
  );
}

function articles(html: string): string[] {
  return [...html.matchAll(/<article class="([^"]*)">/g)].map(
    (m) => m[1] ?? "",
  );
}

describe("GET /__peek/print?file=", () => {
  it("renders only the Markdown file, titled without its extension", async () => {
    const res = await createApp().request("/__peek/print?file=README.md");
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain("<title>README</title>");
    expect(html).toContain("Readme</h1>");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("--shiki-light");
    expect(html).toContain('src="/__peek/raw/img/logo.png"');
    expect(articles(html)).toEqual(["markdown-body"]);
  });

  it("applies the content CSS and leaves out the theme script and UI", async () => {
    const html = await (
      await createApp().request("/__peek/print?file=README.md")
    ).text();

    expect(html).toContain(CUSTOM_CSS);
    expect(html).not.toContain('classList.add("dark")');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<header");
    expect(html).not.toContain("<aside");
  });

  it("keeps content CSS from closing its style element", async () => {
    const res = await createPrintRoutes(
      testDir,
      { contentCss: "a{}</style><script>window.injected=1</script>" },
      createFileTreeCache(testDir),
    ).request("/__peek/print?file=README.md");
    const html = await res.text();

    expect(html).toContain("a{}<\\/style><script>window.injected=1");
    expect(html).not.toContain("</style><script>");
  });

  it("renders a Markdown file that the tree leaves out", async () => {
    const res = await createApp().request("/__peek/print?file=secret.md");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Secret</h1>");
  });

  it("refuses an HTML file", async () => {
    const res = await createApp().request("/__peek/print?file=docs/page.html");
    expect(res.status).toBe(415);
  });

  it("refuses a path outside the directory", async () => {
    const res = await createApp().request("/__peek/print?file=../x.md");
    expect(res.status).toBe(403);
  });

  it("refuses a symlink that leads outside the directory", async () => {
    const res = await createApp().request("/__peek/print?file=escape.md");
    expect(res.status).toBe(403);
  });

  it("returns 404 for a missing file", async () => {
    const res = await createApp().request("/__peek/print?file=missing.md");
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
  });
});

describe("GET /__peek/print?dir=", () => {
  it("renders the Markdown files under a directory in tree order, one per page", async () => {
    const res = await createApp().request("/__peek/print?dir=docs");
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain("<title>docs</title>");
    expect(html.indexOf("Reference</h1>")).toBeLessThan(
      html.indexOf("Guide</h1>"),
    );
    expect(html).not.toContain("Html Page");
    expect(articles(html)).toEqual([
      "markdown-body",
      "markdown-body break-before-page",
    ]);
  });

  it("renders the browsed directory for an empty dir, titled after it", async () => {
    const res = await createApp().request("/__peek/print?dir=");
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain("<title>__test_fixture_print__</title>");
    const order = ["Reference</h1>", "Guide</h1>", "Readme</h1>"].map((h) =>
      html.indexOf(h),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(articles(html)).toHaveLength(3);
  });

  it("leaves out files excluded by .gitignore, HTML files and symlinks out of the tree", async () => {
    const html = await (await createApp().request("/__peek/print?dir=")).text();
    expect(html).not.toContain("Hidden");
    expect(html).not.toContain("Secret");
    expect(html).not.toContain("Html Page");
    expect(html).not.toContain("Only Html");
    expect(html).not.toContain("Outside");
  });

  it(`renders exactly ${PDF_MAX_FILES} files`, async () => {
    const res = await createLimitApp().request("/__peek/print?dir=exact");
    expect(res.status).toBe(200);
    expect(articles(await res.text())).toHaveLength(PDF_MAX_FILES);
  });

  it(`refuses more than ${PDF_MAX_FILES} files, counting those of subdirectories`, async () => {
    // No single directory passes the limit: exact/ holds it, extra.md is one more.
    const res = await createLimitApp().request("/__peek/print?dir=");
    expect(res.status).toBe(422);
    expect(await res.text()).toBe(
      `Too many Markdown files: ${PDF_MAX_FILES + 1} (limit ${PDF_MAX_FILES})`,
    );
  });

  it("refuses a directory without Markdown files", async () => {
    const res = await createApp().request("/__peek/print?dir=site");
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("No Markdown files in this directory");
  });

  it.each(["missing", "ignored", "../x", "README.md"])(
    "returns 404 for %j, which the tree does not have",
    async (dir) => {
      const res = await createApp().request(
        `/__peek/print?dir=${encodeURIComponent(dir)}`,
      );
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("Directory not found");
    },
  );
});

describe("GET /__peek/print parameters", () => {
  it.each(["/__peek/print", "/__peek/print?file=README.md&dir=docs"])(
    "refuses %s",
    async (url) => {
      const res = await createApp().request(url);
      expect(res.status).toBe(400);
    },
  );
});
