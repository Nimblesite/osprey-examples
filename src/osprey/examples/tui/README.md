# TUI API browser

A colored, arrow-key terminal browser over the live GitHub API, written entirely with algebraic effects. The pure browser logic in [`browser.osp`](browser.osp) never touches a socket, a file descriptor or a terminal mode: it only `perform`s `Console.print`, `Terminal.readKey`, `Terminal.raw`, `Http.fetch` and `Http.fetchRaw`, and [`api_browser.osp`](api_browser.osp) wires the live HTTPS handler at the top. [`live.osp`](live.osp) wires the real terminal, for this browser and for the [task board](../statefulhttp), and says after the last frame if the terminal refused raw mode. Navigation depth is the call stack (descend is a call, back is a return), so there is no mutable path state.

```bash
osprey src/osprey/examples/tui --run
make test ONLY=tui
osprey test src/osprey/examples/tui/test
```

Repo list: Up/Down (or k/j) move, Enter browses files, q or Esc quits. File tree: Up/Down move, Enter opens a folder or shows the source, Esc goes back.

[`test/`](test) swaps live HTTPS and terminal I/O for deterministic handlers to exercise full navigation and error-recovery journeys plus `@osprey/prop` cursor and viewport laws.
