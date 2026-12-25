// Live loopback HTTP journey for the Clean Architecture to-do server under GC and ARC [EXAMPLES-SUITE]. The
// suite drives the edge as functions; nothing else ran the compiled server, its socket or its composition
// root. This starts it and pins one session over every route: each status, content type, Location header
// and body, and the lines the server logs for each request and each domain event.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { call, listening } from "./http-journey.mjs";

const PORT = 8080;
const LISTS = "/api/TodoLists";
const ITEMS = "/api/TodoItems";
const BANNER = `cleanarch-todo API on 127.0.0.1:${PORT} — the pipeline is effect handlers; this file is only the edge`;
const named = (id, name) => ({ id, name });
const colour = (code, name) => ({ code, name });
const LOOKUPS = {
  priorities: [named(0, "None"), named(1, "Low"), named(2, "Medium"), named(3, "High")],
  colours: [colour("#E05C4D", "Red"), colour("#D98B2B", "Orange"), colour("#4CAF50", "Green"), colour("#26A69A", "Teal"),
    colour("#5C6BC0", "Blue"), colour("#AB47BC", "Purple"), colour("#78909C", "Grey")],
};
const item = (id, title, done, priority = "None", note = "") => ({ id, title, done, priority, note });
const page = (items, totalCount, hasPreviousPage, hasNextPage) => ({ items, totalCount, hasPreviousPage, hasNextPage });
const invalid = (...errors) => [400, { title: "One or more validation errors occurred.", status: 400, errors }];
const text = (status, words) => [status, `${words}\n`];
const MISMATCH = text(400, "the id in the url must match the id in the payload");
const EMPTY_TITLE = "'Title' must not be empty.";

/** One session, in order: the request, the command the server logs for it (null when the edge answers alone), then the status and body. */
const SESSION = [
  ["GET", LISTS, null, "GetTodosQuery", 200, { ...LOOKUPS, lists: [] }],
  ["POST", LISTS, { title: "Shopping", colour: "" }, "CreateTodoListCommand", 201, 1, `${LISTS}/1`],
  ["POST", LISTS, { title: "Shopping", colour: "" }, "CreateTodoListCommand", ...invalid("'Title' must be unique.")],
  ["POST", LISTS, { title: "", colour: "" }, "CreateTodoListCommand", ...invalid(EMPTY_TITLE)],
  ["POST", LISTS, { title: "x".repeat(201), colour: "#zzz" }, "CreateTodoListCommand",
    ...invalid("'Title' must be at most 200 characters.", "UnsupportedColour: '#zzz' is not a supported colour")],
  ["POST", LISTS, "{bad", null, ...text(400, "the body is not JSON")],
  ["PUT", `${ITEMS}/1`, "[1", null, ...text(400, "the body is not JSON")],
  ["POST", "/api/Nope", "{bad", null, ...text(404, "no such route")],
  ["PATCH", LISTS, "{bad", null, ...text(405, "method not allowed")],
  ["DELETE", `${LISTS}/notanumber`, "{bad", null, ...text(400, "the id in the url must be a whole number: notanumber")],
  ["GET", `${ITEMS}?listId=9`, "{bad", "GetTodoItemsWithPaginationQuery", 200, page([], 0, false, false)],
  ["POST", LISTS, "null", "CreateTodoListCommand", ...invalid(EMPTY_TITLE)],
  ["POST", LISTS, { title: "Banking", colour: "#AB47BC" }, "CreateTodoListCommand", 201, 2, `${LISTS}/2`],
  ["PUT", `${LISTS}/2`, { id: 2, title: "Savings", colour: "#26A69A" }, "UpdateTodoListCommand", 204, ""],
  ["PUT", `${LISTS}/2`, { id: 3, title: "Ghost" }, null, ...MISMATCH],
  ["PUT", `${LISTS}/9`, { id: 9, title: "Ghost" }, "UpdateTodoListCommand", ...text(404, "TodoList 9 was not found")],
  ["POST", ITEMS, { listId: 1, title: "Milk" }, "CreateTodoItemCommand", 201, 1, `${ITEMS}/1`],
  ["POST", ITEMS, { listId: 2, title: "Rent" }, "CreateTodoItemCommand", 201, 2, `${ITEMS}/2`],
  ["POST", ITEMS, { listId: 1, title: "" }, "CreateTodoItemCommand", ...invalid(EMPTY_TITLE)],
  ["POST", ITEMS, { listId: 1, title: "Eggs" }, "CreateTodoItemCommand", 201, 3, `${ITEMS}/3`],
  ["PUT", `${ITEMS}/1`, { id: 1, title: "Oat milk", done: true }, "UpdateTodoItemCommand", 204, "", null, "TodoItemCompletedEvent for 'Oat milk' (#1)"],
  ["PUT", `${ITEMS}/1`, { id: 1, title: "Oat milk", done: true }, "UpdateTodoItemCommand", 204, ""],
  ["PUT", `${ITEMS}/1`, { id: 2, title: "x", done: false }, null, ...MISMATCH],
  ["PUT", `${ITEMS}/9`, { id: 9, title: "x", done: false }, "UpdateTodoItemCommand", ...text(404, "TodoItem 9 was not found")],
  ["PATCH", `${ITEMS}/UpdateDetail/2`, { id: 2, listId: 2, priority: 3, note: "due Friday" }, "UpdateTodoItemDetailCommand", 204, ""],
  ["PATCH", `${ITEMS}/UpdateDetail/9`, { id: 9, listId: 1, priority: 1, note: "" }, "UpdateTodoItemDetailCommand", ...text(404, "TodoItem 9 was not found")],
  ["GET", `${ITEMS}?listId=1&pageNumber=1&pageSize=1`, null, "GetTodoItemsWithPaginationQuery", 200, page([item(3, "Eggs", false)], 2, false, true)],
  ["GET", `${ITEMS}?pageSize=1&pageNumber=2&listId=1`, null, "GetTodoItemsWithPaginationQuery", 200, page([item(1, "Oat milk", true)], 2, true, false)],
  ["GET", `${ITEMS}?listId=2`, null, "GetTodoItemsWithPaginationQuery", 200, page([item(2, "Rent", false, "High", "due Friday")], 1, false, false)],
  ["GET", LISTS, null, "GetTodosQuery", 200, { ...LOOKUPS, lists: [
    { id: 2, title: "Savings", colour: "#26A69A", items: [item(2, "Rent", false, "High", "due Friday")] },
    { id: 1, title: "Shopping", colour: "#78909C", items: [item(3, "Eggs", false), item(1, "Oat milk", true)] },
  ] }],
  ["DELETE", `${ITEMS}/1`, null, "DeleteTodoItemCommand", 204, ""],
  ["DELETE", `${ITEMS}/1`, null, "DeleteTodoItemCommand", ...text(404, "TodoItem 1 was not found")],
  ["DELETE", `${LISTS}/1`, null, "DeleteTodoListCommand", 204, ""],
  ["DELETE", `${LISTS}/notanumber`, null, null, ...text(400, "the id in the url must be a whole number: notanumber")],
  ["PUT", `${ITEMS}/1x`, { id: 1, title: "x", done: false }, null, ...text(400, "the id in the url must be a whole number: 1x")],
  ["GET", "/api/Nope", null, null, ...text(404, "no such route")],
  ["GET", "/", null, null, ...text(404, "no such route")],
  ["PATCH", LISTS, null, null, ...text(405, "method not allowed")],
  ["POST", `${LISTS}/purge`, null, "PurgeTodoListsCommand", 200, { purged: 1 }],
  ["GET", LISTS, null, "GetTodosQuery", 200, { ...LOOKUPS, lists: [] }],
];

const encoded = (body) => (body === null ? "" : typeof body === "string" ? body : JSON.stringify(body));
const send = (method, target, body) => call(PORT, method, target, encoded(body), "application/json");
const requestLine = (command) => `info: CleanArchitecture Request: ${command} by admin@example.com`;

/** The lines the server prints for SESSION, after the banner and the probe that waited for it. */
function expectedLog() {
  const lines = SESSION.flatMap(([, , , command, , , , event]) =>
    [command && requestLine(command), event && `info: CleanArchitecture Domain Event: ${event}`].filter(Boolean));
  return [BANNER, requestLine("GetTodosQuery"), ...lines];
}

function answered(reply, status, answer, location, label) {
  assert.equal(reply.status, status, label);
  assert.equal(reply.headers.location ?? null, location ?? null, `${label}: Location`);
  if (typeof answer === "string") {
    assert.equal(reply.body, answer, label);
    assert.equal(reply.headers["content-type"], answer === "" ? "application/json" : "text/plain", `${label}: content type`);
    return;
  }
  assert.equal(reply.headers["content-type"], "application/json", `${label}: content type`);
  assert.deepEqual(JSON.parse(reply.body), answer, label);
}

async function runMemory(memory) {
  const bin = process.env[`CLEANARCH_BIN_${memory.toUpperCase()}`];
  assert.ok(bin && existsSync(bin), `set CLEANARCH_BIN_${memory.toUpperCase()} to the compiled server`);
  const server = spawn(bin, [], { stdio: ["ignore", "pipe", "ignore"] });
  let printed = "";
  server.stdout.on("data", (chunk) => { printed += chunk; });
  try {
    await listening("cleanarch-todo server", server, async () => (await send("GET", LISTS, null)).status === 200);
    for (const [method, target, body, , status, answer, location] of SESSION) {
      answered(await send(method, target, body), status, answer, location, `[${memory}] ${method} ${target} ${encoded(body).slice(0, 60)}`);
    }
    assert.equal(server.exitCode, null, `[${memory}] the server is still running`);
  } finally {
    const ended = once(server, "exit");
    server.kill("SIGKILL");
    await ended;
  }
  assert.deepEqual(printed.trimEnd().split("\n"), expectedLog(), `[${memory}] the server's log`);
  console.log(`ok cleanarch_todo [${memory}]: ${SESSION.length} requests and ${expectedLog().length} log lines checked`);
}

for (const memory of ["gc", "arc"]) await runMemory(memory);
