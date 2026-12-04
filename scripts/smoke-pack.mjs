// Installs the packed package the way users do (`npm install` without our
// lockfile, so dependency ranges resolve to their latest versions), starts
// the CLI in file and directory mode, and checks that a Markdown file with a
// code block renders. Each mode runs in its own process, so its first
// highlighted block is the one that loads Shiki's WASM engine.
// Run `pnpm build` first.

import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const STARTUP_TIMEOUT_MS = 30_000;
const CODE_MARKDOWN = "# Code\n\n```ts\nconst a = 1;\n```\n";
const PLAIN_MARKDOWN = "# Plain\n\nNo code here.\n";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on("error", reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function fetchWhenReady(url, child) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`peek exited early with code ${child.exitCode}`);
    }
    try {
      return await fetch(url);
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error(`peek did not respond within ${STARTUP_TIMEOUT_MS} ms`);
}

/**
 * Starts peek on `target` and requests each of `checks` in order.
 * `highlighted` says whether the response must contain a Shiki code block.
 */
async function runScenario({ name, bin, target, checks }) {
  const port = await getFreePort();
  const child = spawn(process.execPath, [
    bin,
    target,
    "--port",
    String(port),
    "--no-open",
  ]);
  let output = "";
  child.stdout.on("data", (d) => {
    output += d;
  });
  child.stderr.on("data", (d) => {
    output += d;
  });

  try {
    // A route that renders no Markdown, so readiness loads nothing.
    await fetchWhenReady(`http://localhost:${port}/favicon.ico`, child);
    for (const { path, highlighted } of checks) {
      const res = await fetch(`http://localhost:${port}${path}`);
      const body = await res.text();
      if (res.status !== 200) {
        throw new Error(`${name}: GET ${path} returned ${res.status}`);
      }
      if (body.includes('class="shiki') !== highlighted) {
        throw new Error(
          `${name}: GET ${path} ${highlighted ? "did not contain" : "unexpectedly contained"} a highlighted code block`,
        );
      }
    }
    console.log(`${name}: passed`);
  } catch (e) {
    console.error(output);
    throw e;
  } finally {
    child.kill();
  }
}

if (!existsSync("dist/index.mjs")) {
  console.error("dist/index.mjs not found. Run `pnpm build` first.");
  process.exit(1);
}

const workDir = mkdtempSync(join(tmpdir(), "peek-smoke-"));
let failed = false;

try {
  const tarball = execFileSync(
    "npm",
    ["pack", "--silent", "--pack-destination", workDir],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .at(-1);

  const appDir = join(workDir, "app");
  mkdirSync(appDir);
  writeFileSync(join(appDir, "package.json"), '{ "private": true }\n');
  execFileSync(
    "npm",
    ["install", "--no-audit", "--no-fund", join(workDir, tarball)],
    { cwd: appDir, stdio: "inherit" },
  );
  execFileSync("npm", ["ls", "shiki", "@hono/node-server"], {
    cwd: appDir,
    stdio: "inherit",
  });
  const bin = join(appDir, "node_modules/@makuja/peek/dist/index.mjs");

  const fileDir = join(workDir, "file");
  mkdirSync(fileDir);
  writeFileSync(join(fileDir, "code.md"), CODE_MARKDOWN);

  // The directory root shows the first file, `a.md`, which has no code
  // block, so the request for `b.md` is the first to highlight.
  const docsDir = join(workDir, "docs");
  mkdirSync(docsDir);
  writeFileSync(join(docsDir, "a.md"), PLAIN_MARKDOWN);
  writeFileSync(join(docsDir, "b.md"), CODE_MARKDOWN);

  const scenarios = [
    {
      name: "file mode",
      bin,
      target: join(fileDir, "code.md"),
      checks: [{ path: "/", highlighted: true }],
    },
    {
      name: "directory mode",
      bin,
      target: docsDir,
      checks: [
        { path: "/", highlighted: false },
        { path: "/view?path=b.md", highlighted: true },
      ],
    },
  ];
  for (const scenario of scenarios) {
    try {
      await runScenario(scenario);
    } catch (e) {
      failed = true;
      console.error(e instanceof Error ? e.message : e);
    }
  }
} catch (e) {
  failed = true;
  console.error(e instanceof Error ? e.message : e);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
