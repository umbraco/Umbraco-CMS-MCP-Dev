#!/usr/bin/env node
// Refresh scripts/ci/jest-shard-timings.json from a green "Test" workflow run.
//
//   node scripts/ci/update-jest-shard-timings.mjs <run-id>
//
// Reads the log of every Jest shard job in that run (via the `gh` CLI) and
// records each test file's duration as the time between its PASS/FAIL line
// and the previous one (or the start of the test step, for a shard's first
// file). Jest itself only prints durations for files over 5s, hence the
// timestamps. Files not in the run keep their old timing; files that no
// longer exist are dropped. Run it from the repository root.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const runId = process.argv[2];
if (!runId || !/^\d+$/.test(runId)) {
  console.error("Usage: node scripts/ci/update-jest-shard-timings.mjs <run-id>");
  process.exit(1);
}

const timingsUrl = new URL("./jest-shard-timings.json", import.meta.url);
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const jobs = JSON.parse(
  gh("api", `repos/{owner}/{repo}/actions/runs/${runId}/jobs?per_page=100`),
).jobs.filter((job) => /^Integration \d+\/\d+$/.test(job.name));

if (jobs.length === 0) {
  console.error(`Run ${runId} has no "Integration i/n" jobs.`);
  process.exit(1);
}

const LINE = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (.*)$/;
const RESULT = /^(?:PASS|FAIL) (\S+\.test\.ts)/;
const measured = {};

for (const job of jobs) {
  if (job.conclusion !== "success") {
    console.warn(`Skipping ${job.name}: ${job.conclusion}`);
    continue;
  }
  let previous;
  for (const raw of gh("api", `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`).split("\n")) {
    const line = LINE.exec(raw.trimEnd());
    if (!line) continue;
    const [, stamp, text] = line;
    const time = Date.parse(stamp);
    if (text.startsWith("##[group]Run npm test")) {
      previous = time;
      continue;
    }
    const result = RESULT.exec(text);
    if (result && previous !== undefined) {
      measured[result[1]] = Math.round((time - previous) / 100) / 10;
      previous = time;
    }
  }
}

const timings = { ...JSON.parse(readFileSync(timingsUrl, "utf8")), ...measured };
const sorted = Object.fromEntries(
  Object.entries(timings)
    .filter(([path]) => existsSync(path))
    .sort(([a], [b]) => a.localeCompare(b)),
);
writeFileSync(timingsUrl, JSON.stringify(sorted, null, 2) + "\n");

const total = Object.values(measured).reduce((sum, s) => sum + s, 0);
console.log(`Recorded ${Object.keys(measured).length} files (${Math.round(total)}s) from run ${runId}.`);
