# TUI API browser

A colored, arrow-key terminal browser over the live GitHub API, written entirely with algebraic effects. The program never touches a socket, a file descriptor or a terminal mode: it only `perform`s `Console.print`, `Terminal.readKey`, `Terminal.raw`, `Http.fetch` and `Http.fetchRaw`, and one handler at the top decides what those mean. Navigation depth is the call stack (descend is a call, back is a return), so there is no mutable path state.

```bash
osprey src/osprey/examples/tui/api_browser.osp --run
```

Repo list: Up/Down (or k/j) move, Enter browses files, q or Esc quits. File tree: Up/Down move, Enter opens a folder or shows the source, Esc goes back.
