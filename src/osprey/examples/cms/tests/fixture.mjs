// The Git CMS test fixture [CMS-E2E]: the throwaway Eleventy-shaped site with its bare "published"
// remote, the server compiled under a memory model, the Osprey Native editor's web build, and the
// server's lifecycle, and the API session's site rules, requests and data. Shared by the API session
// (e2e.mjs) and the browser session (editor.spec.mjs).
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { once } from "node:events";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, "../../../../..");
export const osprey = process.env.OSPREY ?? path.join(root, "target/release/osprey");
export const project = path.join(root, "src/osprey/examples/cms");
export const out = path.join(root, "target/cms");
/** The Osprey Native editor's web build, made by the browser host's build script. CMS_EDITOR_DIR names a built one instead (the canary serves editor-shell/). [CMS-EDITOR] */
export const EDITOR = process.env.CMS_EDITOR_DIR ?? path.join(out, "editor-web");
export const ROOTS = ["content", "media"];
export const INIT = "Init site";
/** The site the browser session edits, and the port its server listens on. */
export const BROWSER_SITE = path.join(out, "site-browser");
export const BROWSER_PORT = 4397;
/** The real Eleventy sample site under the CMS, for the author's journey from editor to built site. [CMS-SITE] */
export const ELEVENTY_SITE = path.join(root, "src/osprey/examples/cms/site");
export const AUTHOR_SITE = path.join(out, "site-author");
export const AUTHOR_PORT = 4398;
export const ELEVENTY = path.join(root, "src/toolchain/website/node_modules/.bin/eleventy");
export const BUILD_MS = 300_000;
const LISTEN_MS = 10_000;

/** The site the developer hands over: `src/` and dot-files are what the editor must never be shown. */
export const SITE = {
  "content/index.md": "---\ntitle: Home\n---\n\n# Welcome 👋\n\nWe build *sites* with “curly quotes”, café crème and 🚀.\n\n- [First post](/blog/first/)\n",
  "content/blog/first.md": "# First post\n\n```osp\nfn main() = print(\"hi\")\n```\n\nTyped in an editor that leaves no final newline",
  "content/about.markdown": "# About\n",
  "content/.draft.md": "# A hidden draft\n",
  "media/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#f80"/></svg>\n',
  "media/photo.JPG": Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]),
  "media/notes.txt": "shot list\n",
  "media/tone.mp3": Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb]),
  "media/.Thumbs.db": Buffer.from([0xd0, 0xcf, 0x11, 0xe0]),
  "src/layout.njk": "<h1>{{ title }}</h1>\n",
};

/** Run git in the site and return its trimmed stdout. */
export function git(site, ...args) {
  return execFileSync("git", args, { cwd: site, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export const head = (site) => git(site, "rev-parse", "HEAD");

/** Build the Osprey Native editor for the browser into EDITOR. */
export function buildEditor() {
  mkdirSync(out, { recursive: true });
  if (process.env.CMS_EDITOR_DIR) return;
  execFileSync("node", [path.join(root, "src/toolchain/hosts/web/scripts/build.mjs"), "--app", path.join(project, "editor"), "--title", "Osprey Studio", "--out", EDITOR],
    { env: { ...process.env, OSPREY_BIN: osprey }, stdio: ["ignore", "inherit", "inherit"], timeout: BUILD_MS });
}

/** Every tracked file of the site at `folder`, as `SITE` spells them; build output stays out. */
export function siteFiles(folder) {
  const names = git(folder, "ls-files", "--", ".").split("\n").filter(Boolean);
  return Object.fromEntries(names.map((name) => [name, readFileSync(path.join(folder, name))]));
}

/** Create the throwaway site repository at `site`: the developer's `files`, one commit, a local identity. */
export function createSite(site, files = SITE) {
  rmSync(site, { recursive: true, force: true });
  for (const [file, bytes] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
    writeFileSync(path.join(site, file), bytes);
  }
  git(site, "init", "-q");
  for (const [name, value] of [["user.name", "CMS e2e"], ["user.email", "e2e@cms.invalid"], ["commit.gpgsign", "false"]]) {
    git(site, "config", name, value);
  }
  git(site, "add", "-A");
  git(site, "commit", "-q", "-m", INIT);
  // The published site: a bare repository the working tree pushes to, as a bucket-backed remote would be. [CMS-PUBLISH]
  const remote = `${site}.git`;
  rmSync(remote, { recursive: true, force: true });
  execFileSync("git", ["init", "-q", "--bare", remote]);
  git(site, "remote", "add", "origin", remote);
  git(site, "push", "-q", "-u", "origin", "HEAD");
}

/** The tree's row for `key`. */
export const row = (page, key) => page.locator(`.osp-row[data-row-key="${key}"]`);

/** The status pill whose words are exactly `words` (case-sensitive, so "Saved" never matches "Unsaved"). */
export const status = (page, words) => page.locator(".osp-frame-status").filter({ hasText: new RegExp(`(^|[^A-Za-z])${words}$`) });

/** Select `word` (the `nth` occurrence) in `area` as a person dragging over it would. */
export async function selectWord(area, word, nth = 0) {
  await area.focus();
  await area.evaluate((field, [target, which]) => {
    let at = -1;
    for (let seen = 0; seen <= which; seen += 1) at = field.value.indexOf(target, at + 1);
    if (at < 0) throw new Error(`"${target}" is not in the field`);
    field.setSelectionRange(at, at + target.length);
  }, [word, nth]);
}

/** Build the Eleventy site in `folder` into `built`, as the site's own pipeline would. [CMS-SITE] */
export function buildSite(folder, built) {
  rmSync(built, { recursive: true, force: true });
  execFileSync(ELEVENTY, ["--output", built], { cwd: folder, stdio: "pipe", timeout: 120_000 });
}

const contentTypes = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

async function siteResponse(root, request, response) {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const candidate = path.resolve(root, `.${pathname}`);
    const inside = (file) => file === root || file.startsWith(root + path.sep);
    if (!inside(candidate)) throw new Error("path outside site");
    const file = await realpath((await stat(candidate)).isDirectory() ? path.join(candidate, "index.html") : candidate);
    if (!inside(file)) throw new Error("path outside site");
    const data = await readFile(file);
    response.writeHead(200, { "Content-Type": contentTypes[path.extname(file)] ?? "application/octet-stream" });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    response.writeHead(404).end();
  }
}

/** Serve the built site on loopback and return its async shutdown function. */
export async function serveSite(built, port) {
  const root = await realpath(built);
  const server = http.createServer((request, response) => void siteResponse(root, request, response));
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

/** The commit the published site (the bare remote) holds. */
export const published = (site) => execFileSync("git", ["--git-dir", `${site}.git`, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();

/** Compile the server under `memory` and return its binary (or reuse a Phase 1 cached binary). */
export function build(memory) {
  const prebuilt = process.env[`CMS_BIN_${memory.toUpperCase()}`];
  if (prebuilt) {
    if (!existsSync(prebuilt)) throw new Error(`[${memory}] missing cached binary ${prebuilt}`);
    return prebuilt;
  }
  const binary = path.join(out, `cms-${memory}`);
  const args = [project, "--compile", "--quiet", "--warnings-as-errors", `--memory=${memory}`, "-o", binary];
  try {
    execFileSync(osprey, args, { stdio: ["ignore", "pipe", "pipe"], timeout: BUILD_MS });
  } catch (error) {
    throw new Error(`[${memory}] the server did not compile:\n${error.stdout}${error.stderr}`, { cause: error });
  }
  return binary;
}

/** Fail unless the port is free: a server left behind would answer instead of the one under test. */
export async function unused(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const open = await new Promise((resolve) => {
      const probe = http.request({ host: "127.0.0.1", port, method: "GET", path: "/", agent: false }, (reply) => {
        reply.resume();
        resolve(true);
      });
      probe.on("error", () => resolve(false));
      probe.end();
    });
    if (!open) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`something already listens on port ${port}; stop it before the test`);
}

/** Resolve once the server answers on the port; reject as soon as it exits, or after LISTEN_MS. */
function listening(server, port) {
  const deadline = Date.now() + LISTEN_MS;
  return new Promise((resolve, reject) => {
    const exited = () => reject(new Error(`the server exited (${server.exitCode ?? server.signalCode}) before it listened`));
    const giveUp = () => {
      server.off("exit", exited);
      reject(new Error(`nothing listened on port ${port} within ${LISTEN_MS} ms`));
    };
    server.once("exit", exited);
    const probe = () => {
      if (server.exitCode !== null || server.signalCode !== null) return;
      const request = http.request({ host: "127.0.0.1", port, method: "GET", path: "/api/tree", agent: false }, (reply) => {
        reply.resume();
        server.off("exit", exited);
        resolve();
      });
      request.on("error", () => (Date.now() < deadline ? setTimeout(probe, 50) : giveUp()));
      request.end();
    };
    probe();
  });
}

/** Spawn the server on the throwaway site, with the settings in `ctx.env` if any, and resolve once it listens; its log is kept beside the binary. */
export async function start(ctx, binary) {
  const logPath = path.join(out, `cms-${ctx.memory}.log`);
  const log = openSync(logPath, "w");
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("CMS_")));
  const server = spawn(binary, [], { cwd: root, stdio: ["ignore", log, log],
    env: { ...env, CMS_REPO: ctx.site, CMS_PORT: String(ctx.port), CMS_ROOTS: ROOTS.join(","), CMS_EDITOR: EDITOR, ...ctx.env } });
  try {
    await listening(server, ctx.port);
  } catch (error) {
    server.kill();
    throw new Error(`[${ctx.memory}] ${error.message}\n--- ${path.relative(root, logPath)} ---\n${readFileSync(logPath, "utf8").slice(-2000)}`, { cause: error });
  }
  return server;
}

/** Kill the server and wait for it to go, so the port is free for the next memory. */
export function stop(server) {
  return new Promise((resolve) => {
    if (server.exitCode !== null || server.signalCode !== null) return resolve();
    server.once("exit", resolve);
    server.kill();
  });
}

// The API session's site rules, requests and data [CMS-E2E] ----------------------------------

/** [CMS-KINDS] */
const KINDS = {
  md: "markdown", markdown: "markdown",
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", svg: "image", avif: "image",
  mp4: "video", webm: "video", mov: "video",
  mp3: "audio", wav: "audio", ogg: "audio", m4a: "audio", flac: "audio",
};

export const MEDIA = ["image", "video", "audio"];
const kind = (file) => KINDS[path.posix.extname(file).slice(1).toLowerCase()] ?? "other";

/** What the tree must list for `files`: those under the roots, hidden ones left out, sorted by path. [CMS-API-TREE] */
export function listed(files) {
  const shown = (file) => ROOTS.includes(file.split("/")[0]) && !file.split("/").some((segment) => segment.startsWith("."));
  return files.filter(shown).sort().map((file) => ({ path: file, kind: kind(file) }));
}

/** Every rule of [CMS-PATH-SAFE] broken one way each. */
export const UNSAFE = [
  "../etc/passwd", "content/../x.md", ".git/config", "content/.hidden.md", "/abs.md", "src/layout.njk", "content",
  "content//a.md", "content/a b.md", "content/a;rm.md", "content/$(x).md", "content/a'.md", "content/a\\.md", "",
  `content/${"a".repeat(300)}.md`,
  `content/${"a".repeat(190)}.md`, "content/..", "content/./x.md", "content/sub/.env", "content/x.md/", "media",
  "Content/index.md", 'content/a"b.md', "content/a`b.md", "content/a$b.md", "content/a&b.md", "content/a%b.md",
  "content/a\tb.md", "content/é.md",
];

/** The longest path the rule lets through: 200 bytes exactly, so a missing file (404), never an unsafe one (400). */
export const LONGEST = `content/${"a".repeat(189)}.md`;

/** The routes that take a path, each with the request an editor would send beside it. */
export const ROUTES = [
  { method: "GET", route: "/api/file" },
  { method: "PUT", route: "/api/file", body: "# overwrite\n" },
  { method: "DELETE", route: "/api/file" },
  { method: "POST", route: "/api/upload", params: { part: 0, parts: 1 }, body: Buffer.from("x").toString("base64") },
  { method: "GET", route: "/api/media" },
];

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const REQUEST_MS = 30_000;

/** One request over loopback HTTP, its body sent as a browser sends a string; resolves with status, Content-Type and bytes. */
export function call(port, method, target, body = "") {
  const payload = Buffer.from(body);
  const request = { host: "127.0.0.1", port, method, path: target, agent: false,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Length": payload.length } };
  return new Promise((resolve, reject) => {
    const sent = http.request(request, (reply) => {
      const chunks = [];
      reply.on("data", (chunk) => chunks.push(chunk));
      reply.on("end", () => resolve({ status: reply.statusCode, type: reply.headers["content-type"], body: Buffer.concat(chunks) }));
    });
    sent.setTimeout(REQUEST_MS, () => sent.destroy(new Error(`${method} ${target}: no reply within ${REQUEST_MS} ms`)));
    sent.on("error", reject);
    sent.end(payload);
  });
}

/** The request target: every query value encoded as the editor's encodeURIComponent encodes it, `/` included. */
export function target(route, params) {
  const query = Object.entries(params).map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("&");
  return `${route}?${query}`;
}

/** A Content-Type without the formatting HTTP lets vary: lower case, no blanks around `;`. */
export const mediaType = (type) => (type ?? "").toLowerCase().split(";").map((part) => part.trim()).join(";");

/** A deterministic clip: `size` bytes holding every byte value, NUL included. */
export function clip(size) {
  const bytes = Buffer.allocUnsafe(size);
  let state = 0x9e3779b9;
  for (let index = 0; index < size; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[index] = (state >>> 24) ^ (index & 0xff);
  }
  return bytes;
}

/** The most base64 characters the editor sends in one part. [CMS-API-UPLOAD] */
const PART = 786432;

/** The base64 of `bytes` in parts of PART characters, as the editor splits it. */
export function parts(bytes) {
  const encoded = bytes.toString("base64");
  return Array.from({ length: Math.ceil(encoded.length / PART) }, (_, index) => encoded.slice(index * PART, (index + 1) * PART));
}

/** Every entry of the site outside `.git`: its path and, for a file, the hash of its bytes. */
export function snapshot(site) {
  return readdirSync(site, { recursive: true, withFileTypes: true })
    .filter((entry) => path.relative(site, entry.parentPath).split(path.sep)[0] !== ".git")
    .map((entry) => {
      const full = path.join(entry.parentPath, entry.name);
      return `${path.relative(site, full)}${entry.isFile() ? ` ${sha256(readFileSync(full))}` : ""}`;
    })
    .sort();
}


export async function openBrowserJourney(page, ignoreConsoleError = () => false) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !ignoreConsoleError(message.text())) errors.push(message.text());
  });
  await page.goto("/");
  return errors;
}

export async function runBrowserSteps(test, page, steps) {
  for (const step of steps) await test.step(step.name, () => step(page));
}
