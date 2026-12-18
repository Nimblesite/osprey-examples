// Phase 3 coverage gate [EXAMPLES-COVERAGE]: merges every `osprey test --coverage-json` report,
// keeps only files under src/osprey/examples/ (excluding laid registry packages), and enforces
// each project's minimum line coverage in coverage-thresholds.json. Reads reports only.
// Usage: node scripts/coverage.mjs [--thresholds <path>] <checkout> <report.json...>
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
let thresholdsPath = join(repoRoot, "coverage-thresholds.json");
if (argv[0] === "--thresholds") {
  thresholdsPath = argv[1];
  argv.splice(0, 2);
}
const [checkout, ...reports] = argv;
if (!checkout || reports.length === 0) {
  console.error("usage: node scripts/coverage.mjs [--thresholds <path>] <checkout> <report.json...>");
  process.exit(2);
}

const config = JSON.parse(readFileSync(thresholdsPath, "utf8"));
const floor = Number(config.default_threshold ?? 90);
const projects = config.projects ?? {};
const owned = ["src/osprey/examples"];
const failures = [];
if (!(floor >= 80 && floor <= 100)) {
  failures.push(`default_threshold ${floor}% must be between 80% and 100%`);
}
for (const [project, threshold] of Object.entries(projects)) {
  if (!(threshold >= floor && threshold <= 100)) {
    failures.push(`${project}: threshold ${threshold}% is below default_threshold ${floor}%`);
  }
}

const under = (file, prefix) => file === prefix || file.startsWith(`${prefix}/`);
const ours = (file) => owned.some((prefix) => under(file, prefix));
const projectOf = (file) =>
  Object.keys(projects)
    .filter((prefix) => under(file, prefix))
    .sort((a, b) => b.length - a.length)[0];

const lines = new Map();
for (const report of reports) {
  const parsed = JSON.parse(readFileSync(report, "utf8"));
  for (const [absolute, body] of Object.entries(parsed.files ?? {})) {
    const file = relative(resolve(checkout), resolve(absolute)).split(sep).join("/");
    if (!ours(file)) continue;
    const hits = lines.get(file) ?? new Map();
    for (const [line, count] of Object.entries(body.lines ?? {})) {
      hits.set(line, (hits.get(line) ?? 0) + Number(count));
    }
    lines.set(file, hits);
  }
}

const tally = new Map();
for (const [file, hits] of lines) {
  const project = projectOf(file);
  if (!project) {
    failures.push(`${file}: in no project of ${thresholdsPath}`);
    continue;
  }
  const counts = tally.get(project) ?? { files: 0, lines: 0, covered: 0 };
  counts.files += 1;
  for (const count of hits.values()) {
    counts.lines += 1;
    if (count > 0) counts.covered += 1;
  }
  tally.set(project, counts);
}

for (const [project, threshold] of Object.entries(projects)) {
  const counts = tally.get(project);
  if (!counts || counts.lines === 0) {
    failures.push(`${project}: no coverage reported`);
    continue;
  }
  const percent = Math.floor((counts.covered / counts.lines) * 1000) / 10;
  const status = percent < threshold ? "FAIL" : "ok  ";
  console.log(`${status} ${project}: ${counts.files} files, ${counts.covered}/${counts.lines} lines, ${percent}% (threshold ${threshold}%)`);
  if (percent < threshold) {
    failures.push(`${project}: coverage ${percent}% is below ${threshold}%`);
  }
}

for (const failure of failures) console.error(failure);
if (failures.length > 0) process.exit(1);
