#!/usr/bin/env node
// Checks that the guidance stays current and that the published metadata agrees.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = relativePath => fs.readFileSync(path.join(ROOT, relativePath), "utf8");

let pass = 0, fail = 0;
function check(name, problems) {
  if (problems.length === 0) {
    console.log(`PASS ${name}`);
    pass++;
  } else {
    console.log(`FAIL ${name}: ${problems.join("; ")}`);
    fail++;
  }
}

function markdownFiles(directory) {
  return fs.readdirSync(path.join(ROOT, directory), { withFileTypes: true }).flatMap(entry => {
    const relativePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(relativePath);
    return entry.name.endsWith(".md") ? [relativePath] : [];
  });
}

const guidance = ["skills", "agents", "commands"].flatMap(markdownFiles);
const retired = [
  ["Node.js 20 image", /node:20\b/],
  ["Google provider 5", /~> 5\./],
  ["a gcloud flag that does not exist", /--startup-cpu-boost/],
  ["503 for a full Cloud Run service", /503 "no available instance/],
  ["Cloud Functions 2nd gen name", /Cloud Functions \(2nd gen\) or|Cloud Functions 2nd gen have/]
];
check("guidance has no retired versions or commands", guidance.flatMap(file =>
  retired.filter(([, pattern]) => pattern.test(read(file))).map(([label]) => `${file}: ${label}`)));

const terraform = read("skills/terraform-gcp/references/cloud-sql.md");
const sqlExample = terraform.slice(terraform.indexOf('resource "google_sql_database_instance"'));
check("Cloud SQL example sets the edition its tier needs",
  /edition\s+= "ENTERPRISE"[^\n]*\n\s+tier\s+= "db-custom-/.test(sqlExample) ? [] : ["edition is missing before the db-custom tier"]);

const iamAudit = read("skills/gcp-iam-audit/SKILL.md");
check("no example grants serviceAccountUser on a project",
  /gcloud projects add-iam-policy-binding(?:[^\n]*\\\n)+[^\n]*roles\/iam\.serviceAccountUser/.test(iamAudit)
    ? ["skills/gcp-iam-audit/SKILL.md grants it project-wide"] : []);

const version = JSON.parse(read(".claude-plugin/plugin.json")).version;
const marketplaceVersion = JSON.parse(read(".claude-plugin/marketplace.json")).plugins[0].version;
const changelogVersion = read("CHANGELOG.md").match(/^## \[([^\]]+)\]/m)[1];
check("version matches in both manifests and the changelog",
  new Set([version, marketplaceVersion, changelogVersion]).size === 1 ? [] : [`${version}, ${marketplaceVersion}, ${changelogVersion}`]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
