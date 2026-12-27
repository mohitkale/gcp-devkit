#!/usr/bin/env node
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const SCRIPT = path.join(__dirname, "..", "skills", "gcp-cost-check", "scripts", "cost-check.cjs");
const FIXTURES = path.join(__dirname, "cost-fixtures");
const cases = [
  {
    name: "idle and oversized resources are listed with savings and advice",
    fixture: "busy-project.json",
    includes: [
      "Cost check for demo-project (read-only)",
      "up to 123.00 USD a month",
      "1. Idle VM: batch-1 (us-central1-a), up to 73.00 USD a month",
      "Idle disk: old-data (us-central1-a), up to 50.00 USD a month",
      "Oversized VM: batch-1 (us-central1-a), up to 30.50 USD a month",
      "Stopped VM: old-vm", "Stopped Cloud SQL instance: archive-db",
      "20 GB, not attached to any VM since 2026-10-02",
      "Unused external IP address: unused-ip",
      "GKE clusters: container.googleapis.com is off in this project",
      "Oversized Cloud SQL instance suggestions in us-central1: ERROR"
    ],
    excludes: ["live-ip", "private-ip", "orders-db", "small-1", "done-1", "Unattached disk: old-data"]
  },
  {
    name: "a project without the Recommender API still gets the basic checks",
    fixture: "no-recommender.json",
    args: ["--project", "demo-project"],
    includes: ["Unattached disk: spare", "the Recommender API is off"],
    excludes: ["Google's estimate"]
  },
  {
    name: "a clean project has no findings",
    fixture: "clean-project.json",
    args: ["--project", "demo-project"],
    includes: ["Nothing idle or oversized was found in the parts that were checked"],
    excludes: ["Not checked", "Google's estimate"]
  },
  {
    name: "missing access stops with a clear error",
    fixture: "no-access.json",
    args: ["--project", "demo-project"],
    status: 1,
    includes: ["could not see which APIs are on in demo-project", "PERMISSION_DENIED"],
    excludes: ["Nothing idle"]
  },
  {
    name: "an unsafe project id is rejected",
    fixture: "clean-project.json",
    args: ["--project", "demo; echo unsafe"],
    status: 1,
    includes: ["characters that are not allowed"],
    excludes: ["What to look at"]
  }
];

let pass = 0, fail = 0;
function report(name, problems) {
  if (problems.length === 0) {
    console.log(`PASS ${name}`);
    pass++;
  } else {
    console.log(`FAIL ${name}: ${problems.join("; ")}`);
    fail++;
  }
}

for (const test of cases) {
  const result = spawnSync(process.execPath, [SCRIPT, ...(test.args || []), "--fixture", path.join(FIXTURES, test.fixture)], { encoding: "utf8" });
  const output = result.stdout + result.stderr;
  report(test.name, [
    ...(result.status === (test.status || 0) ? [] : [`exit status ${result.status}`]),
    ...test.includes.filter(text => !output.includes(text)).map(text => `missing "${text}"`),
    ...test.excludes.filter(text => output.includes(text)).map(text => `unexpected "${text}"`)
  ]);
}

// Every gcloud call in the script must only read.
const source = fs.readFileSync(SCRIPT, "utf8");
const listed = [...source.matchAll(/list: \[([^\]]+)\]/g)].map(match => match[1]);
const called = [...source.matchAll(/gcloud\(\["([^\]]+)\]/g)].map(match => match[1]);
report("the script only runs list and get-value commands", [
  ...listed.filter(command => !command.endsWith('"list"')),
  ...called.filter(command => !/"list"|"get-value"/.test(command)),
  ...(listed.length === 6 && called.length === 3 ? [] : [`expected 6 lists and 3 calls, found ${listed.length} and ${called.length}`])
]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
