import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const link = /(?:\]\(|(?:href|src)=")(?!https?:|mailto:|#)([^)"\s#]+)/g;
// Upstream READMEs stay byte-identical and are checked by verify-vendored-upstreams.mjs.
const upstream = /\/(?:LICENSES|third_party)\/|^src\/osprey\/packages\/(?:window_size|url_launcher|go_router|collection|logging|meta|plugin_platform_interface|url_launcher_platform_interface|adaptive_breakpoints|adaptive_navigation)\/(?:README|CHANGELOG)\.md$/;
const files = execFileSync("git", ["ls-files", "-coz", "--exclude-standard", "*.md"], { encoding: "utf8" });
const documents = files.split("\0").filter((file) => !upstream.test(file) && statSync(file, { throwIfNoEntry: false })?.isFile());
const problems = documents.flatMap((file) => [...readFileSync(file, "utf8").matchAll(link)]
  .filter(([, target]) => !existsSync(path.resolve(path.dirname(file), target)))
  .map(([, target]) => `${file}: ${target}`));
console.log(problems.length ? problems.join("\n") : `${documents.length} documents: every relative link resolves`);
process.exitCode = Number(problems.length > 0);
