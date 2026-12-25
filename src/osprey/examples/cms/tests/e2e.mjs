// End-to-end acceptance for the Git CMS [CMS-E2E]: the server is compiled by
// Osprey under GC and ARC, pointed at a throwaway site repository and driven
// over real loopback HTTP as an editor works — open, edit, save, create,
// delete, upload in parts, preview, history — and sent every unsafe path of
// [CMS-PATH-SAFE]. Each step asserts the reply, the file bytes and the git log.
// Run from the repository root:
//   node src/osprey/examples/cms/tests/e2e.mjs
// [CMS-API], [CMS-API-TREE], [CMS-API-SAVE], [CMS-API-UPLOAD], [CMS-KINDS]
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { EDITOR, INIT, LONGEST, MEDIA, ROOTS, ROUTES, SITE, UNSAFE, build, buildEditor, call, clip, createSite, git, head, listed, mediaType, out, parts, published, root,
  sha256, snapshot, start, stop, target, unused } from "./fixture.mjs";

const PORT = 4399;
const MEMORIES = ["gc", "arc"];
const INDEX = "content/index.md";
const BURST = 22;
const SHA = /^[0-9a-f]{40}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// The session's own files and identity ---------------------------------------------------------

/** Files the developer keeps in hidden folders or under unsafe names: on disk and in git, never listed and never served. [CMS-PATH-SAFE] */
const TUCKED = {
  "content/.obsidian/note.md": "# In a hidden folder\n", "media/.cache/thumb.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  "content/has space.md": "# An unsafe name\n", "media/a&b.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
};
const STARTING = { ...SITE, ...TUCKED };
/** The unsafe paths that exist: a rule that only failed to find a file would let these through. */
const OFF_LIMITS = [...Object.keys(TUCKED), "content/.draft.md", "media/.Thumbs.db"];
/** The identity each session's server commits with: the default, then a configured one. [CMS-CONFIG] */
const IDENTITY = { gc: {}, arc: { CMS_AUTHOR_NAME: "Ada O-Brien", CMS_AUTHOR_EMAIL: "ada@site.example" } };
const signature = ({ CMS_AUTHOR_NAME = "Osprey CMS", CMS_AUTHOR_EMAIL = "cms@localhost" }) => `${CMS_AUTHOR_NAME} <${CMS_AUTHOR_EMAIL}>`;

// Counted assertions, git and HTTP ------------------------------------------------------------

let assertions = 0;

/** `assert.equal`, counted so the run ends with how many checks it made. */
function equal(actual, expected, label) {
  assertions += 1;
  assert.equal(actual, expected, label);
}

function deepEqual(actual, expected, label) {
  assertions += 1;
  assert.deepEqual(actual, expected, label);
}

function ok(value, label) {
  assertions += 1;
  assert.ok(value, label);
}

const lastSubject = (site) => git(site, "log", "-1", "--format=%s");
const log = (site) => git(site, "log", "--format=%H").split("\n");
const disk = (site, file) => readFileSync(path.join(site, file));
const exists = (site, file) => existsSync(path.join(site, file));
/** Assert a reply's status and Content-Type; return its bytes. `type` is the full header, or its essence alone. */
function typed(reply, status, type, label) {
  equal(reply.status, status, `${label}: status`);
  const got = mediaType(reply.type);
  equal(type.includes(";") ? got : got.split(";")[0], type, `${label}: Content-Type`);
  return reply.body;
}

/** Assert a JSON reply: `status` and the Content-Type every JSON reply carries; return what it decoded to. */
function json(reply, status, label) {
  typed(reply, status, "application/json;charset=utf-8", label);
  let parsed = null;
  try {
    parsed = JSON.parse(reply.body.toString("utf8"));
  } catch {
    parsed = null;
  }
  ok(parsed !== null && typeof parsed === "object", `${label}: body is a JSON object`);
  return parsed;
}

/** Assert a failure: `status` (or any 4xx) and the `{"error": "<reason>"}` no failure may omit. */
function failure(reply, status, label) {
  if (status === "4xx") ok(reply.status >= 400 && reply.status < 500, `${label}: status is 4xx, got ${reply.status}`);
  const parsed = json(reply, status === "4xx" ? reply.status : status, label);
  ok(typeof parsed.error === "string" && parsed.error.length > 0, `${label}: {"error": "<reason>"}`);
  return parsed;
}

/** Assert a failure whose whole body is `{"error": reason}`: the exact status and the exact words. */
function refusal(reply, status, reason, label) {
  deepEqual(failure(reply, status, label), { error: reason }, `${label}: the reason`);
}

// The editor's requests ------------------------------------------------------------------------

/** The server survived the step: no request may take it down. */
function alive(ctx, label) {
  ok(ctx.server.exitCode === null && ctx.server.signalCode === null, `${label}: the server is still running`);
}

/** The files the tree lists that are of one of `kinds`, sorted by path. */
const shown = (ctx, ...kinds) => listed([...ctx.files]).filter((file) => kinds.includes(file.kind)).map((file) => file.path);
const say = (ctx, text) => `${text} [${ctx.memory}]`;

const fileCall = (ctx, method, route, file, body) => call(ctx.port, method, target(route, { path: file }), body);
const fileLabel = (ctx, method, route, file) => say(ctx, `${method} ${route} ${file}`);

async function readText(ctx, route, file, mime) {
  return typed(await fileCall(ctx, "GET", route, file), 200, mime, fileLabel(ctx, "GET", route, file));
}

const fetched = (ctx, file) => readText(ctx, "/api/file", file, "text/plain;charset=utf-8");
const previewed = (ctx, file) => readText(ctx, "/api/media", file, "text/plain;charset=utf-8");

async function changeFile(ctx, method, file, body) {
  return json(await fileCall(ctx, method, "/api/file", file, body), 200, fileLabel(ctx, method, "/api/file", file));
}

const save = (ctx, file, text) => changeFile(ctx, "PUT", file, text);
const remove = (ctx, file) => changeFile(ctx, "DELETE", file);

/** POST one part of an upload; the reply. */
function send(ctx, file, params, body) {
  return call(ctx.port, "POST", target("/api/upload", { path: file, ...params }), body);
}

/** A write the server committed: it replied the commit HEAD now is, the only new commit, with the subject and a clean tree. */
function committed(ctx, reply, file, verb) {
  const done = `${verb} ${file}`;
  const label = say(ctx, done);
  equal(reply.path, file, `${label}: path`);
  ok(SHA.test(reply.commit ?? ""), `${label}: commit is a 40-hex sha`);
  equal(head(ctx.site), reply.commit, `${label}: HEAD is the replied commit`);
  equal(log(ctx.site).length, ctx.made.length + 2, `${label}: one new commit`);
  equal(lastSubject(ctx.site), done, `${label}: git log -1 --format=%s`);
  equal(git(ctx.site, "log", "-1", "--format=%an <%ae> / %cn <%ce>"), `${signature(ctx.env)} / ${signature(ctx.env)}`, `${label}: author and committer are the configured identity`);
  equal(git(ctx.site, "status", "--porcelain"), "", `${label}: working tree clean`);
  equal(published(ctx.site), ctx.live, `${label}: saving never publishes`);
  alive(ctx, label);
  ctx.made.push({ sha: reply.commit, subject: done });
}

/** GET /api/tree is exactly the files the session knows of, sorted, with their kinds. */
async function tree(ctx) {
  const reply = json(await call(ctx.port, "GET", "/api/tree"), 200, say(ctx, "GET /api/tree"));
  deepEqual(reply.roots, ROOTS, say(ctx, "tree: roots"));
  deepEqual(reply.files, listed([...ctx.files]), say(ctx, "tree: files, sorted, with kinds"));
}

// The session ----------------------------------------------------------------------------------

/** The editor opens the site: the page, the tree, and every file as it is on disk. */
async function browse(ctx) {
  const page = await call(ctx.port, "GET", "/");
  const label = say(ctx, "GET /");
  ok(typed(page, 200, "text/html;charset=utf-8", label).equals(readFileSync(path.join(EDITOR, "index.html"))), `${label}: the editor page as built`);
  ok(page.body.includes('id="osprey-root"'), `${label}: the page holds the Osprey Native root`);
  for (const [file, type] of [["host.js", "text/javascript;charset=utf-8"], ["host.css", "text/css;charset=utf-8"]]) {
    ok(typed(await call(ctx.port, "GET", `/${file}`), 200, type, `${label} ${file}`).equals(readFileSync(path.join(EDITOR, file))), `${label}: ${file} as built`);
  }
  await tree(ctx);
  for (const file of shown(ctx, "markdown")) {
    ok((await fetched(ctx, file)).equals(disk(ctx.site, file)), say(ctx, `GET /api/file ${file}: the bytes on disk`));
  }
  await notText(ctx);
  await preview(ctx);
  await missing(ctx);
}

/** Only Markdown is edited as text: every other file under the roots is a 400. */
async function notText(ctx) {
  for (const file of shown(ctx, ...MEDIA, "other")) {
    refusal(await fileCall(ctx, "GET", "/api/file", file), 400, notMarkdown(file), fileLabel(ctx, "GET", "/api/file", file));
  }
}

/** Every image, video and audio file previews as the base64 of the bytes on disk. */
async function preview(ctx) {
  for (const file of shown(ctx, ...MEDIA)) {
    const label = say(ctx, `GET /api/media ${file}`);
    const encoded = (await previewed(ctx, file)).toString("utf8").replace(/\s/g, "");
    ok(BASE64.test(encoded), `${label}: base64 text`);
    ok(Buffer.from(encoded, "base64").equals(disk(ctx.site, file)), `${label}: decodes to the bytes on disk`);
  }
}

/** A missing file is a 404 with a reason, never an empty page or an empty preview. */
async function missing(ctx) {
  for (const [route, file] of [["/api/file", "content/missing.md"], ["/api/media", "media/missing.png"]]) {
    refusal(await fileCall(ctx, "GET", route, file), 404, `${file} does not exist`, fileLabel(ctx, "GET", route, file));
  }
}

/** Requests the API has no answer for, each refused in its own words: no `path`, the wrong kind of file for the route, no such route. */
async function misdirected(ctx) {
  const before = head(ctx.site);
  for (const { method, route, body } of ROUTES) {
    refusal(await call(ctx.port, method, route, body), 400, "path is required", say(ctx, `${method} ${route} without a path`));
  }
  for (const file of [...shown(ctx, ...MEDIA, "other"), "media/new.txt"]) {
    refusal(await fileCall(ctx, "PUT", "/api/file", file, "# text\n"), 400, notMarkdown(file), fileLabel(ctx, "PUT", "/api/file", file));
  }
  for (const file of shown(ctx, "markdown", "other")) {
    refusal(await fileCall(ctx, "GET", "/api/media", file), 400, notMedia(file), fileLabel(ctx, "GET", "/api/media", file));
  }
  for (const [method, route] of [["GET", "/api/nope"], ["POST", "/api/tree"], ["GET", "/api/file/extra"], ["DELETE", "/"]]) {
    refusal(await call(ctx.port, method, route), 404, `no route for ${method} ${route}`, say(ctx, `${method} ${route}`));
  }
  refusal(await fileCall(ctx, "DELETE", "/api/file", "content/blog"), 404, "content/blog does not exist", say(ctx, "DELETE /api/file content/blog, a folder"));
  equal(head(ctx.site), before, say(ctx, "misdirected requests: no new commit"));
  settled(ctx, "misdirected requests");
}

/** Edit the home page and save it; save the same text again, which changes nothing. */
async function editHome(ctx) {
  const text = `${disk(ctx.site, INDEX).toString("utf8")}\nEdited in the [${ctx.memory}] session.\n`;
  const first = await save(ctx, INDEX, text);
  committed(ctx, first, INDEX, "Edit");
  ok(disk(ctx.site, INDEX).equals(Buffer.from(text)), say(ctx, `Edit ${INDEX}: the bytes on disk are what was sent`));
  ok((await fetched(ctx, INDEX)).equals(Buffer.from(text)), say(ctx, `GET /api/file ${INDEX}: what was saved`));
  const again = await save(ctx, INDEX, text);
  equal(again.commit, first.commit, say(ctx, "second save of the same text: replies HEAD"));
  equal(log(ctx.site).length, ctx.made.length + 1, say(ctx, "second save of the same text: no new commit"));
}

/** Create a page two folders deep, then delete it; a second delete and a read find nothing. */
async function nestedPage(ctx) {
  const file = "content/blog/2026/new.md";
  const text = "# New page\n\nSaved from the editor.\n";
  ok(!exists(ctx.site, "content/blog/2026"), say(ctx, `new ${file}: its folder does not exist yet`));
  committed(ctx, await save(ctx, file, text), file, "Edit");
  ctx.files.add(file);
  ok(disk(ctx.site, file).equals(Buffer.from(text)), say(ctx, `Edit ${file}: the bytes on disk, folders created`));
  await tree(ctx);
  await removedFromSite(ctx, file);
  const before = head(ctx.site);
  refusal(await fileCall(ctx, "DELETE", "/api/file", file), 404, `${file} does not exist`, say(ctx, `DELETE ${file} again`));
  refusal(await fileCall(ctx, "GET", "/api/file", file), 404, `${file} does not exist`, say(ctx, `GET /api/file ${file} after the delete`));
  equal(head(ctx.site), before, say(ctx, `delete of the missing ${file}: no new commit`));
}

/** A page under a folder that does not exist yet, named with every character the rule allows. */
async function namedPage(ctx) {
  const file = "content/drafts/my-page_v2.0.md";
  committed(ctx, await save(ctx, file, "# Draft\n"), file, "Edit");
  ctx.files.add(file);
  await tree(ctx);
  ok((await fetched(ctx, file)).toString("utf8") === "# Draft\n", say(ctx, `GET /api/file ${file}: what was saved`));
}

/** An editor may clear a page: an empty body is a save like any other, and the empty file opens. */
async function emptiedPage(ctx) {
  const file = "content/empty.md";
  committed(ctx, await save(ctx, file, ""), file, "Edit");
  ctx.files.add(file);
  equal(disk(ctx.site, file).length, 0, say(ctx, `Edit ${file}: an empty file on disk`));
  equal((await fetched(ctx, file)).length, 0, say(ctx, `GET /api/file ${file}: empty text`));
  await tree(ctx);
}

async function removedFromSite(ctx, file) {
  committed(ctx, await remove(ctx, file), file, "Delete");
  ctx.files.delete(file);
  ok(!exists(ctx.site, file), say(ctx, `Delete ${file}: gone from disk`));
  await tree(ctx);
}

/** Media is deleted like a page, and committed as such. */
const deletedMedia = (ctx) => removedFromSite(ctx, "media/notes.txt");

/** After `what`, nothing was written and the server still answers. */
function settled(ctx, what) {
  equal(git(ctx.site, "status", "--porcelain"), "", say(ctx, `${what}: nothing written, working tree clean`));
  alive(ctx, say(ctx, `after the ${what}`));
}

/** `file` is not on the site and no commit was made since `before`. */
function absent(ctx, file, before, label) {
  ok(!exists(ctx.site, file), `${label}: the target was not created`);
  equal(head(ctx.site), before, `${label}: no new commit`);
}

/** Send every part of `bytes` to `file` in order: the early parts are only acknowledged and commit nothing; the last reply is returned. */
async function deliver(ctx, file, bytes) {
  const split = parts(bytes);
  const before = head(ctx.site);
  for (const [index, body] of split.slice(0, -1).entries()) {
    const label = say(ctx, `POST /api/upload ${file} part ${index} of ${split.length}`);
    equal(json(await send(ctx, file, { part: index, parts: split.length }, body), 200, label).received, index, `${label}: {"received": ${index}}`);
    absent(ctx, file, before, label);
  }
  const last = split.length - 1;
  return json(await send(ctx, file, { part: last, parts: split.length }, split.at(-1)), 200, say(ctx, `POST /api/upload ${file} part ${last} of ${split.length}`));
}

/** Upload a video in four parts, then preview it; it is media, so it is not text. */
async function uploaded(ctx) {
  const file = "media/clip.mp4";
  const bytes = clip(2_000_000);
  equal(new Set(bytes).size, 256, "the clip holds every byte value, NUL included");
  equal(parts(bytes).length, 4, "2,000,000 bytes are four parts of at most 786432 characters");
  const reply = await deliver(ctx, file, bytes);
  committed(ctx, reply, file, "Upload");
  ctx.files.add(file);
  equal(sha256(disk(ctx.site, file)), sha256(bytes), say(ctx, `Upload ${file}: the sha256 of the bytes on disk is the clip's`));
  await preview(ctx);
  await tree(ctx);
  await notText(ctx);
}

/** An image may land under any root: the kind comes from the extension, not the folder. */
async function uploadedToSite(ctx, file, size) {
  const bytes = clip(size);
  committed(ctx, await deliver(ctx, file, bytes), file, "Upload");
  ctx.files.add(file);
  ok(disk(ctx.site, file).equals(bytes), say(ctx, `Upload ${file}: the bytes on disk are the clip's`));
  await tree(ctx);
}

const uploadedImage = (ctx) => uploadedToSite(ctx, "content/picture.png", 70_000);

const BAD_RANGE = "part must satisfy 0 <= part < parts <= 4096";
const NO_NUMBER = "parseInt: invalid integer";
const BAD_SIZE = "a part must hold 1 to 786432 bytes of base64";
const MAX_PART_BYTES = 786_432;
const notMedia = (file) => `${file} is not an image, video or audio file`;
const notMarkdown = (file) => `${file} is not a Markdown file`;

/** The uploads the server must refuse, each with the reason it gives: out of order, out of range, no number, too big, empty, undecodable, or not a media kind. */
function refused(split) {
  const small = split[0];
  return [
    ["media/oops.mp4", { part: 1, parts: 2 }, split[1], "part 0 of media/oops.mp4 has not arrived"],
    ["media/oops.mp4", { part: 2, parts: 2 }, small, BAD_RANGE],
    ["media/oops.mp4", { part: -1, parts: 2 }, small, BAD_RANGE],
    ["media/oops.mp4", { part: 0, parts: 0 }, small, BAD_RANGE],
    ["media/oops.mp4", { part: 0, parts: 4097 }, small, BAD_RANGE],
    ["media/oops.mp4", { part: 0 }, small, NO_NUMBER],
    ["media/oops.mp4", { parts: 1 }, small, NO_NUMBER],
    ["media/oops.mp4", { part: "x", parts: 1 }, small, NO_NUMBER],
    ["media/oops.mp4", { part: 0, parts: 2 }, "", BAD_SIZE],
    ["media/oops.mp4", { part: 0, parts: 2 }, "A".repeat(MAX_PART_BYTES + 1), BAD_SIZE],
    ["media/big.bin", { part: 0, parts: 1 }, small, notMedia("media/big.bin")],
    ["content/note.md", { part: 0, parts: 1 }, small, notMedia("content/note.md")],
  ];
}

/** Each refused upload is a 400 with its own reason that leaves its target and the log as they were. */
async function rejectedUploads(ctx) {
  const attempts = refused(parts(clip(590_000)));
  const before = head(ctx.site);
  const untouched = async (label, file) => absent(ctx, file, before, label);
  for (const [file, params, body, reason] of attempts) {
    const label = say(ctx, `POST /api/upload ${file} ${JSON.stringify(params)}`);
    equal(failure(await send(ctx, file, params, body), 400, label).error, reason, `${label}: the reason`);
    await untouched(label, file);
  }
  const garbled = say(ctx, "POST /api/upload media/oops.mp4 with a body that is not base64");
  const why = failure(await send(ctx, "media/oops.mp4", { part: 0, parts: 1 }, "!!!!not base64!!!!"), 400, garbled).error;
  ok(why.startsWith("the parts of media/oops.mp4 are not valid base64: "), `${garbled}: the reason, got ${why}`);
  await untouched(garbled, "media/oops.mp4");
  const edge = say(ctx, "POST /api/upload media/oops.mp4 part 0 of 4096, a part of exactly 786432 bytes");
  deepEqual(json(await send(ctx, "media/oops.mp4", { part: 0, parts: 4096 }, "A".repeat(MAX_PART_BYTES)), 200, edge), { received: 0 }, `${edge}: accepted`);
  await untouched(edge, "media/oops.mp4");
  alive(ctx, say(ctx, `after ${attempts.length + 1} refused uploads`));
}

/** The editor retries the refused upload in order and it works: a failed upload must not jam its path. */
const retriedUpload = (ctx) => uploadedToSite(ctx, "media/oops.mp4", 590_000);

/** One unsafe path against every route that takes one: 400 with a reason, and no commit. */
async function refusedPath(ctx, unsafe, before) {
  for (const { method, route, params, body } of ROUTES) {
    const label = say(ctx, `${method} ${route} ${JSON.stringify(unsafe)}`);
    failure(await call(ctx.port, method, target(route, { path: unsafe, ...params }), body), 400, label);
    equal(head(ctx.site), before, `${label}: no new commit`);
  }
}

/** Every unsafe path: nothing is answered but 400, nothing on disk is written, removed or changed. */
async function unsafePaths(ctx) {
  const before = head(ctx.site);
  const outside = path.resolve(ctx.site, "..", "etc", "passwd");
  ok(!existsSync(outside), say(ctx, `control: ${path.relative(root, outside)} does not exist beforehand`));
  const [untouched, config] = [snapshot(ctx.site), readFileSync(path.join(ctx.site, ".git/config"))];
  for (const unsafe of [...UNSAFE, ...OFF_LIMITS]) await refusedPath(ctx, unsafe, before);
  deepEqual(snapshot(ctx.site), untouched, say(ctx, "unsafe paths: nothing on disk was written, removed or changed"));
  ok(readFileSync(path.join(ctx.site, ".git/config")).equals(config), say(ctx, "unsafe paths: .git/config is untouched"));
  ok(!existsSync(outside), say(ctx, "unsafe paths: nothing was written beside the site"));
  settled(ctx, "unsafe paths");
}

/** The 200-byte path is the longest the rule lets through: a missing file (404), never an unsafe one (400). */
async function longestPath(ctx) {
  equal(Buffer.byteLength(LONGEST), 200, "control: the longest accepted path is 200 bytes");
  const before = head(ctx.site);
  refusal(await call(ctx.port, "GET", target("/api/file", { path: LONGEST })), 404, `${LONGEST} does not exist`, say(ctx, "GET /api/file <200 bytes>"));
  equal(head(ctx.site), before, say(ctx, "GET /api/file <200 bytes>: no new commit"));
}

/** GET /api/history against what the session committed: newest first, each subject, at most 20, and `git log` agrees. */
async function history(ctx, moment) {
  const label = say(ctx, `GET /api/history ${moment}`);
  const reply = json(await call(ctx.port, "GET", "/api/history"), 200, label);
  const made = [{ sha: ctx.init, subject: INIT }, ...ctx.made].reverse();
  ok(Array.isArray(reply.commits), `${label}: commits is a list`);
  equal(reply.commits.length, Math.min(made.length, 20), `${label}: every commit, twenty at most`);
  deepEqual(reply.commits.map(({ sha, subject }) => ({ sha, subject })), made.slice(0, 20), `${label}: newest first, with the session's subjects`);
  reply.commits.forEach((commit, index) => ok(typeof commit.date === "string" && commit.date.length > 0, `${label}: commit ${index} has a date`));
  deepEqual(log(ctx.site).slice(0, reply.commits.length), reply.commits.map((commit) => commit.sha), `${label}: git log agrees`);
  const dates = git(ctx.site, "log", `-${reply.commits.length}`, "--format=%cI").split("\n");
  deepEqual(reply.commits.map((commit) => commit.date), dates, `${label}: each date is its commit's, in strict ISO 8601`);
}

/** The history before and after more saves than it lists. */
async function historySteps(ctx) {
  await history(ctx, "after the edits");
  const base = disk(ctx.site, INDEX).toString("utf8");
  for (let revision = 1; revision <= BURST; revision += 1) {
    const text = revision === 3 ? `${base}\n${"A long paragraph. ".repeat(10_000)}\n` : `${base}\n\nRevision ${revision}.\n`;
    committed(ctx, await save(ctx, INDEX, text), INDEX, "Edit");
  }
  await history(ctx, `after ${BURST} more saves`);
}

/** GET /api/status: how many saved commits the published site does not have yet. [CMS-PUBLISH] */
async function unpublished(ctx, label) {
  const status = json(await call(ctx.port, "GET", "/api/status"), 200, `${label}: GET /api/status`);
  const expected = Number(git(ctx.site, "rev-list", "--count", `${ctx.live}..HEAD`));
  equal(status.unpublished, expected, `${label}: unpublished counts the commits since the last publish`);
  equal(status.remote, true, `${label}: the site has a remote to publish to`);
  deepEqual(Object.entries(status).sort(), [["reason", ""], ["remote", true], ["unpublished", expected]], `${label}: the whole status, with no reason`);
  return status.unpublished;
}

/** POST /api/publish pushes every saved commit, and only then does the published site move. [CMS-PUBLISH] */
async function publishSteps(ctx) {
  const label = say(ctx, "publish");
  const waiting = await unpublished(ctx, `${label} before`);
  ok(waiting > 0, `${label}: there are saved changes to publish`);
  equal(published(ctx.site), ctx.live, `${label}: nothing published until asked`);
  const reply = json(await call(ctx.port, "POST", "/api/publish"), 200, `${label}: POST /api/publish`);
  equal(reply.published, waiting, `${label}: every waiting commit published`);
  equal(reply.commit, head(ctx.site), `${label}: the published commit is HEAD`);
  equal(published(ctx.site), head(ctx.site), `${label}: the remote now holds HEAD`);
  ctx.live = head(ctx.site);
  equal(await unpublished(ctx, `${label} after`), 0, `${label}: nothing left to publish`);
  const again = json(await call(ctx.port, "POST", "/api/publish"), 200, `${label}: POST /api/publish again`);
  equal(again.published, 0, `${label}: publishing twice publishes nothing`);
  equal(published(ctx.site), head(ctx.site), `${label}: the remote is unchanged`);
  alive(ctx, label);
}

/** A site with no remote to publish to: the status counts nothing and gives git's reason, and publishing fails with that reason as a 500. [CMS-PUBLISH] */
async function noRemote(ctx) {
  const label = say(ctx, "no remote");
  const branch = git(ctx.site, "rev-parse", "--abbrev-ref", "HEAD");
  ok(await unpublished(ctx, `${label} before`) > 0, `${label}: there are saved changes waiting`);
  git(ctx.site, "branch", "--unset-upstream");
  const status = json(await call(ctx.port, "GET", "/api/status"), 200, `${label}: GET /api/status`);
  ok(typeof status.reason === "string" && status.reason.includes("no upstream configured for branch"), `${label}: git's reason, got ${status.reason}`);
  deepEqual(Object.entries(status).sort(), [["reason", status.reason], ["remote", false], ["unpublished", 0]], `${label}: nothing counted, no remote`);
  refusal(await call(ctx.port, "POST", "/api/publish"), 500, status.reason, `${label}: POST /api/publish`);
  equal(published(ctx.site), ctx.live, `${label}: nothing was published`);
  git(ctx.site, "branch", `--set-upstream-to=origin/${branch}`);
  ok(await unpublished(ctx, `${label} restored`) > 0, `${label}: the saved changes still wait`);
  alive(ctx, label);
}

/** One editor session, in the order an editor lives it. */
const STEPS = [
  browse, misdirected, editHome, publishSteps, nestedPage, namedPage, emptiedPage, deletedMedia,
  uploaded, uploadedImage, rejectedUploads, retriedUpload, unsafePaths, longestPath, historySteps, noRemote, publishSteps,
];

/** One editor session against the server built for `memory`. */
async function session(memory) {
  const binary = build(memory);
  const site = path.join(out, `site-${memory}`);
  createSite(site, STARTING);
  const ctx = { memory, site, port: PORT, files: new Set(Object.keys(SITE)), env: IDENTITY[memory], made: [], init: head(site), live: head(site), server: null };
  equal(log(site).length, 1, say(ctx, "the site starts with one commit"));
  deepEqual(git(site, "ls-files").split("\n"), Object.keys(STARTING).sort(), say(ctx, "the site holds the files the developer committed"));
  await unused(PORT);
  try {
    ctx.server = await start(ctx, binary);
    for (const step of STEPS) await step(ctx);
  } finally {
    if (ctx.server) await stop(ctx.server);
  }
}

buildEditor();
for (const memory of MEMORIES) {
  const before = assertions;
  await session(memory);
  console.log(`ok cms [${memory}]: ${assertions - before} assertions over an editor session`);
}
console.log(`${assertions} assertions passed, 0 failed`);
