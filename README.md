<p align="center">
  <img src="docs/assets/readme-hero.svg" alt="Osprey Examples: real programs that show what Osprey is for, built by the released compiler and checked on every Osprey change" width="100%">
</p>

<p align="center">
  <a href="https://www.ospreylang.dev/docs/"><b>Osprey docs</b></a> ·
  <a href="docs/specs/examples.md">Spec</a> ·
  <a href="proofs/README.md">Proofs</a> ·
  <a href="docs/plans/examples.md">Plan</a> ·
  <a href="https://github.com/Nimblesite/osprey">Osprey language</a>
</p>

<h2>What this is</h2>

<p><b>Osprey is uncompromising: safe, elegant and fast, all at once.</b> These twelve programs show what it is for. Each teaches one lesson or shows something the others do not, compiles with warnings as errors, and runs its own checks under Osprey's memory managers — GC, Perceus ARC, and compile-time ownership where supported — alongside <code>@osprey/prop</code> property tests, executable doctests, and machine-checked Lean 4 proofs. They build with the released compiler, and Osprey runs <code>scripts/test.sh</code> as a canary against every compiler change before it merges.</p>

<table>
  <tr>
    <td width="25%" valign="top"><b>🏆 Worth reading</b><br>No smoke tests or near-duplicates. Every README opens with the lesson.</td>
    <td width="25%" valign="top"><b>🧪 Checked</b><br>Builds, goldens, 6 test suites (150 tests, 29 doctests) and live HTTP journeys on Linux and macOS.</td>
    <td width="25%" valign="top"><b>🛡️ Verified</b><br><code>@osprey/prop</code> laws &amp; model checks, 5 Lean 4 proofs, 5 rejected mutants and a 68-row conformance oracle.</td>
    <td width="25%" valign="top"><b>🐤 Canaries</b><br>Osprey's CI runs <code>scripts/test.sh</code> against its own compiler before every merge.</td>
  </tr>
</table>

<h2>The examples</h2>

<table>
  <tr><th>Example</th><th>What it shows</th><th>Checks &amp; verification</th></tr>
  <tr><td><a href="src/osprey/examples/ast_map">AST map</a></td><td>Osprey's AST beside Python's, TypeScript's, C#'s and Rust's, generated from each compiler by an Osprey program</td><td>0 unfiled nodes &amp; live compiler probes (GC, ARC)</td></tr>
  <tr><td><a href="src/osprey/examples/cleanarch_todo">Clean Architecture to-do</a></td><td>Effects and handlers replace MediatR's pipeline: retry and multi-principal what-if replay</td><td>110 tests (<code>@osprey/prop</code>), 22 doctests, live HTTP journey over every route, <a href="proofs/CleanArchDomain.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/cms">Git CMS</a></td><td>A CMS whose only database is a git repository, in TypeScript-flavor Osprey on <code>@osprey/express</code></td><td>2,634-assertion HTTP API journey, <code>@osprey/prop</code> security suite, <a href="proofs/CmsPaths.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/talon/backend">Talon Bank server</a></td><td>A SQLite ledger behind effect handlers, with auditing and metrics, answering a JSON API (<a href="https://github.com/Nimblesite/osprey-native">app in Osprey Native</a>)</td><td>18 tests (ledger conservation model check), 7 doctests, golden, live HTTP journey over every route, <a href="proofs/TalonLedger.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/handlers">Effect handlers</a></td><td>Callable handlers, control operations and return clauses beside Koka, OCaml, Eff and Effekt</td><td>Byte-exact goldens across both flavors (GC, ARC, ownership)</td></tr>
  <tr><td><a href="src/osprey/examples/graphics">Graphics scenes</a></td><td>Three real-time scenes: Osprey computes fixed-point motion, Metal or Direct3D 12 shades pixels</td><td>660 frames of each scene without a GPU, golden (GC, ARC), <a href="proofs/TuiAndGraphics.lean">Lean 4 fixed-point trig proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/ios">iPhone counter</a></td><td>SwiftUI over Osprey logic through a generated C header, with logging as an effect</td><td><code>macos</code>, <code>ios-sim</code> and <code>ios</code> target checks (ARC)</td></tr>
  <tr><td><a href="src/osprey/examples/tensor_backends">Tensor backends</a></td><td>One <code>Tensor</code> effect answered on host lists or GPU buffers, in Default and Python flavor</td><td>Host &amp; GPU runs in both flavors (GC, ARC)</td></tr>
  <tr><td><a href="src/osprey/examples/projects/four_flavors">Four flavors</a></td><td>One project importing across TypeScript, Default, ML and Python flavor modules</td><td>Golden (GC, ARC, ownership), <code>@osprey/prop</code> suite, <code>@osprey/bounded</code> ranges with six refused bugs, <a href="proofs/FourFlavorsPricing.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/statefulhttp">Stateful HTTP</a></td><td>State at every level of an API and TUI client, each owned by its layer's handler</td><td>Live HTTP E2E, scripted client suite (<code>@osprey/prop</code>), <a href="proofs/TuiAndGraphics.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/tui">TUI API browser</a></td><td>A terminal browser over the live GitHub API where every side effect is an effect</td><td>Scripted E2E journeys, <code>@osprey/prop</code> suite, <a href="proofs/TuiAndGraphics.lean">Lean 4 proof</a></td></tr>
  <tr><td><a href="src/osprey/examples/profiling">Profiling</a></td><td>The two programs the profiler guide runs: a CPU hot spot and an ARC leak check</td><td>GC, ARC (<code>0 live objects</code>) and ownership runs</td></tr>
</table>

<h2>Formal verification and guarantees</h2>

<p>Every pure domain and security boundary is verified at three levels (<a href="proofs/README.md">proofs/README.md</a>, <a href="coverage-thresholds.json">coverage-thresholds.json</a>):</p>

<ul>
  <li><b>Property laws &amp; model checking (<code>@osprey/prop</code>):</b> deterministic generators, Hypothesis-style shrinking, stateful ledger conservation model checking, and planted-bug tests that fail unless the property catches and shrinks each bug.</li>
  <li><b>Lean 4.25.0 proofs &amp; conformance oracle (<code>scripts/verify-proofs.sh</code>):</b> 5 kernel-checked proof modules with zero <code>sorry</code>/custom axioms, 5 planted-bug mutants Lean must reject, and a 68-row byte-for-byte conformance oracle comparing Lean's <code>#eval</code> against the compiled Osprey production modules under GC and ARC.</li>
  <li><b>Compile-time memory safety:</b> every example checks under GC and Perceus ARC (with exit leak checking), and ownership-clean examples additionally build and run under <code>--memory=ownership</code>.</li>
</ul>

<h2>Build and test</h2>

<p>Work on it from any device: <a href=".devcontainer/README.md">the dev container</a> has every Linux tool the checks need (CI itself runs on GitHub's Ubuntu and macOS runners), and <a href="CLOUD-SETUP.md">CLOUD-SETUP.md</a> sets the repository up in Claude's cloud.</p>

<p>Everything builds from this checkout with released Osprey only: the compiler at <code>scripts/osprey-version</code> (<code>v0.51.2</code>), checked against its SHA-256, and <code>@osprey/bounded</code>, <code>@osprey/express</code>, <code>@osprey/json</code> and <code>@osprey/prop</code> from the registry. You need <code>git-lfs</code>, <code>node</code> and <a href="https://docs.astral.sh/uv/">uv</a>, on macOS (Apple silicon) or Linux (x64).</p>

<table>
  <tr><th>Command</th><th>What it does</th></tr>
  <tr><td><code>make setup</code></td><td>Fetches Git LFS files (when inside git), verifies the pinned compiler and lays the locked registry packages</td></tr>
  <tr><td><code>make build</code></td><td>Compiles or checks every example under GC, ARC and ownership and pre-builds all 6 test suites (<code>ONLY="handlers talon"</code> narrows it)</td></tr>
  <tr><td><code>make test</code></td><td>Runs every example's checks, goldens, E2E journeys, doctests, Lean 4 proofs and coverage gate (<code>ONLY="handlers talon"</code> narrows it)</td></tr>
  <tr><td><code>make lint</code></td><td>Checks READMEs, links, Osprey flavors, <code>--analyse</code> lints, shell, workflows, CI/proof gate contracts, Rust clippy and Deslop duplication</td></tr>
  <tr><td><code>make ci</code></td><td>Runs the full local CI pipeline: <code>lint</code>, Lean 4 proofs, <code>build</code>, cached tests, then coverage gate</td></tr>
  <tr><td><code>make clean</code></td><td>Removes <code>target/</code> and laid registry packages</td></tr>
</table>

<h2>Where this came from</h2>

<p>These examples were developed in the <a href="https://github.com/Nimblesite/osprey">Osprey repository</a> and moved here with their history. Osprey keeps the language, the toolchain and its test fixtures, and runs <code>scripts/test.sh</code> as a canary.</p>

<p>MIT, © NIMBLESITE PTY LTD, Australia.</p>
