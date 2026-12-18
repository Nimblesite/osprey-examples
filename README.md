<p align="center">
  <img src="docs/assets/readme-hero.svg" alt="Osprey Examples: real programs that show what Osprey is for, built by the released compiler and checked on every Osprey change" width="100%">
</p>

<p align="center">
  <a href="https://www.ospreylang.dev/docs/"><b>Osprey docs</b></a> ·
  <a href="docs/specs/examples.md">Spec</a> ·
  <a href="docs/plans/examples.md">Plan</a> ·
  <a href="https://github.com/Nimblesite/osprey">Osprey language</a>
</p>

<h2>What this is</h2>

<p><b>Programs that show what Osprey is for.</b> Each one teaches one lesson or shows something the others do not, and each one builds with warnings as errors and runs its own checks under both of Osprey's memory managers. They build with the released compiler, the way you would use it, and Osprey runs the same checks against every change to its compiler before it merges.</p>

<table>
  <tr>
    <td width="33%" valign="top"><b>🏆 Worth reading</b><br>No smoke tests or near-duplicates. Every README opens with the lesson.</td>
    <td width="33%" valign="top"><b>🧪 Checked</b><br>Builds, byte-exact goldens and test suites, under GC and ARC, on Linux and macOS.</td>
    <td width="33%" valign="top"><b>🐤 Canaries</b><br>Osprey's CI runs these checks against its own compiler, so a regression shows up there first.</td>
  </tr>
</table>

<h2>The examples</h2>

<table>
  <tr><th>Example</th><th>What it shows</th></tr>
  <tr><td><a href="src/osprey/examples/ast_map">AST map</a></td><td>Osprey's AST beside Python's, TypeScript's, C#'s and Rust's, each generated from its own compiler, as a mind map of language features you open one at a time. The generator is an Osprey program</td></tr>
  <tr><td><a href="src/osprey/examples/cleanarch_todo">Clean Architecture to-do</a></td><td>Effects and handlers replace MediatR's pipeline: one handler retries a request, another answers it for three users</td></tr>
  <tr><td><a href="src/osprey/examples/cms">Git CMS</a></td><td>A content management system whose only database is a git repository, in TypeScript-flavor Osprey on the Express port</td></tr>
  <tr><td><a href="src/osprey/examples/talon/backend">Talon Bank server</a></td><td>A SQLite ledger behind effect handlers, with auditing and metrics, answering a JSON API. Its app is in <a href="https://github.com/Nimblesite/osprey-native">Osprey Native</a></td></tr>
  <tr><td><a href="src/osprey/examples/handlers">Effect handlers</a></td><td>Callable handlers, control operations and answer transforms, each beside the same program in Koka, OCaml, Eff and Effekt</td></tr>
  <tr><td><a href="src/osprey/examples/graphics">Graphics scenes</a></td><td>Three real-time scenes: Osprey runs the scene, a Metal or Direct3D 12 host draws it</td></tr>
  <tr><td><a href="src/osprey/examples/ios">iPhone counter</a></td><td>SwiftUI over Osprey logic through a generated C header, with logging as an effect</td></tr>
  <tr><td><a href="src/osprey/examples/tensor_backends">Tensor backends</a></td><td>One <code>Tensor</code> effect answered on host lists or GPU buffers, in Default and Python flavor</td></tr>
  <tr><td><a href="src/osprey/examples/projects/four_flavors">Four flavors</a></td><td>One project importing between TypeScript, Default, ML and Python flavor modules</td></tr>
  <tr><td><a href="src/osprey/examples/statefulhttp">Stateful HTTP</a></td><td>State at every level of an API, each owned by the handler installed for that layer</td></tr>
  <tr><td><a href="src/osprey/examples/tui">TUI API browser</a></td><td>A terminal browser over the live GitHub API where every side effect is an effect</td></tr>
  <tr><td><a href="src/osprey/examples/profiling">Profiling</a></td><td>The two programs the profiler guide runs: a CPU hot spot and an ARC leak check</td></tr>
</table>

<h2>Build and test</h2>

<p>Everything builds from this checkout with released Osprey only: the compiler at <code>scripts/osprey-version</code>, checked against its SHA-256, and <code>@osprey/express</code> and <code>@osprey/json</code> from the registry. You need <code>git-lfs</code>, <code>node</code> and <a href="https://docs.astral.sh/uv/">uv</a>, on macOS (Apple silicon) or Linux (x64).</p>

<table>
  <tr><th>Command</th><th>What it does</th></tr>
  <tr><td><code>make setup</code></td><td>Fetches Git LFS files, verifies the pinned compiler and lays the locked registry packages</td></tr>
  <tr><td><code>make build</code></td><td>Builds or checks every example under GC and ARC and pre-builds test suites (<code>ONLY="handlers talon"</code> narrows it)</td></tr>
  <tr><td><code>make test</code></td><td>Runs every example's checks, goldens, E2E journeys and coverage gate under GC and ARC (<code>ONLY="handlers talon"</code> narrows it)</td></tr>
  <tr><td><code>make lint</code></td><td>Checks READMEs, links, Osprey flavors, shell, workflows, 3-phase CI shape, Rust clippy and Deslop duplication</td></tr>
  <tr><td><code>make ci</code></td><td>Runs the full local CI pipeline: <code>lint</code>, <code>build</code>, then <code>test</code></td></tr>
  <tr><td><code>make clean</code></td><td>Removes <code>target/</code> and laid registry packages</td></tr>
</table>

<h2>Where this came from</h2>

<p>These examples were developed in the <a href="https://github.com/Nimblesite/osprey">Osprey repository</a> and moved here with their history. Osprey keeps the language, the toolchain and its test fixtures, and runs these checks as canaries.</p>

<p>MIT, © NIMBLESITE PTY LTD, Australia.</p>
