// Phase 3 coverage gate [EXAMPLES-COVERAGE] [COVERAGE-RATCHET]: merges every `osprey test --coverage-json`
// report, keeps only files under src/osprey/examples/ (excluding laid registry packages), enforces each
// project's minimum line coverage in coverage-thresholds.json, and with --baseline verifies no threshold
// dropped or project was removed relative to main. Reads reports only.
// Usage: node scripts/coverage.mjs [--thresholds <path>] [--baseline <path>] <checkout> <report.json...>
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
let thresholdsPath = join(repoRoot, "coverage-thresholds.json");
let baselinePath = null;
while (argv[0] === "--thresholds" || argv[0] === "--baseline") {
  const flag = argv.shift();
  const value = argv.shift();
  if (!value) {
    console.error(`missing value for ${flag}`);
    process.exit(2);
  }
  if (flag === "--thresholds") thresholdsPath = value;
  else baselinePath = value;
}
const [checkout, ...reports] = argv;
if (!checkout || reports.length === 0) {
  console.error("usage: node scripts/coverage.mjs [--thresholds <path>] [--baseline <path>] <checkout> <report.json...>");
  process.exit(2);
}

const config = JSON.parse(readFileSync(thresholdsPath, "utf8"));
const floor = Number(config.default_threshold ?? 90);
const projects = config.projects ?? {};
const formal = config.formal_verification ?? null;
const owned = ["src/osprey/examples"];
const failures = [];
if (!(floor >= 80 && floor <= 100)) {
  failures.push(`default_threshold ${floor}% must be between 80% and 100%`);
}
if (Object.keys(projects).length === 0) {
  failures.push(`${thresholdsPath}: defines no projects`);
}
for (const [project, threshold] of Object.entries(projects)) {
  if (!(threshold >= floor && threshold <= 100)) {
    failures.push(`${project}: threshold ${threshold}% is below default_threshold ${floor}%`);
  }
}
if (formal !== null) {
  for (const key of ["proofs", "mutants_rejected", "oracle_rows"]) {
    if (!Number.isInteger(formal[key]) || formal[key] < 1) {
      failures.push(`formal_verification.${key} must be an integer >= 1`);
    }
  }
}

if (baselinePath) {
  if (!existsSync(baselinePath)) {
    failures.push(`${baselinePath}: baseline file not found`);
  } else {
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
    const baseFloor = Number(baseline.default_threshold ?? 0);
    if (floor < baseFloor) {
      failures.push(`default_threshold ${floor}% is below baseline ${baseFloor}% (thresholds only ratchet up)`);
    }
    for (const [project, baseThreshold] of Object.entries(baseline.projects ?? {})) {
      if (!(project in projects)) {
        failures.push(`${project}: threshold ${baseThreshold}% was removed (thresholds only ratchet up)`);
      } else if (Number(projects[project]) < Number(baseThreshold)) {
        failures.push(`${project}: threshold ${projects[project]}% is below baseline ${baseThreshold}% (thresholds only ratchet up)`);
      }
    }
    if (baseline.formal_verification) {
      for (const [key, baseCount] of Object.entries(baseline.formal_verification)) {
        const cur = Number(formal?.[key] ?? -1);
        if (cur < Number(baseCount)) {
          failures.push(`formal_verification.${key} ${cur} is below baseline ${baseCount} (thresholds only ratchet up)`);
        }
      }
    }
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
