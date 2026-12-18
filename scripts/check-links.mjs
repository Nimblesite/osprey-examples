import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const link = /(?:\]\(|(?:href|src)=")(?!https?:|mailto:|#)([^)"\s#]+)/g;
const files = execFileSync("git", ["ls-files", "-coz", "--exclude-standard", "*.md"], { encoding: "utf8" });
const documents = files.split("\0").filter((file) => file && statSync(file, { throwIfNoEntry: false })?.isFile());
const problems = documents.flatMap((file) => [...readFileSync(file, "utf8").matchAll(link)]
  .filter(([, target]) => !existsSync(path.resolve(path.dirname(file), target)))
  .map(([, target]) => `${file}: ${target}`));
console.log(problems.length ? problems.join("\n") : `${documents.length} documents: every relative link resolves`);
process.exitCode = Number(problems.length > 0);
