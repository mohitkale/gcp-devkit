#!/usr/bin/env node
// Checks that every skill works on its own, in any agent that reads the Agent Skills format.
// Installers such as `npx skills add` copy one skill folder at a time, so nothing may point outside it.
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SKILLS = path.join(ROOT, "skills");
const PLUGIN = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));
// Some agents show the model only skill names, so each name must say which tool it is for.
const TOPIC = /gcp|gcloud|cloud-run|gke|firestore/;
// Old slash commands that now start a renamed skill.
const OLD_NAMES = {
  "iam-audit": "gcp-iam-audit"
};
const FIELDS = ["name", "description", "license", "compatibility", "metadata", "allowed-tools"];
const CLAUDE_ONLY = [
  ["$ARGUMENTS", /\$ARGUMENTS/],
  ["a CLAUDE_ variable", /CLAUDE_[A-Z_]+/],
  ["a slash command", new RegExp(`/${PLUGIN.name}:`)],
  ["a Claude tool name", /\b(Glob|Grep|WebFetch|WebSearch|AskUserQuestion|TodoWrite)\b|\b(Read|Write|Edit|Bash|Task) tool\b/],
  ["a subagent of this plugin", new RegExp(`\\b(${fs.readdirSync(path.join(ROOT, "agents")).map(file => path.basename(file, ".md")).join("|")})\\b`)],
  ["the plugin folder", /plugin(?:'s)? (?:root|folder)|\bthis plugin\b/i]
];

let pass = 0;
let fail = 0;

function runTest(testName, testBody) {
  try {
    const detail = testBody();
    console.log(`PASS ${testName}${detail ? ` (${detail})` : ""}`);
    pass++;
  } catch (error) {
    console.log(`FAIL ${testName}: ${error.message}`);
    fail++;
  }
}

function report(problems) {
  if (problems.length > 0) throw new Error(problems.join("; "));
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const entryPath = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(entryPath) : [entryPath];
  });
}

function parseSkill(name) {
  const source = fs.readFileSync(path.join(SKILLS, name, "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
  const [, frontmatter, body] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const fields = {};
  for (const line of frontmatter.split("\n")) {
    const match = line.match(/^([\w-]+):\s*(.*)$/);
    if (match) fields[match[1]] = match[2].replace(/^"(.*)"$/, "$1");
  }
  return { name, fields, body };
}

function withCopy(name, packageJson, body) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "skill-alone-"));
  try {
    if (packageJson) fs.writeFileSync(path.join(project, "package.json"), JSON.stringify(packageJson));
    const copy = path.join(project, ".agents", "skills", name);
    fs.cpSync(path.join(SKILLS, name), copy, { recursive: true });
    return body(copy);
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
}

const skills = fs.readdirSync(SKILLS).filter(name => fs.statSync(path.join(SKILLS, name)).isDirectory()).map(parseSkill);

runTest("skills use only fields from the open format", () => {
  report(skills.flatMap(({ name, fields }) => [
    ...Object.keys(fields).filter(key => !FIELDS.includes(key)).map(key => `${name}: unknown field ${key}`),
    ...(fields.name === name ? [] : [`${name}: name is ${fields.name}`]),
    ...(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) && name.length <= 64 ? [] : [`${name}: invalid name`]),
    ...(fields.description && fields.description.length <= 1024 ? [] : [`${name}: description missing or over 1024 characters`]),
    ...((fields.compatibility || "").length <= 500 ? [] : [`${name}: compatibility over 500 characters`])
  ]));
  return `${skills.length} skills`;
});

runTest("skill names say which tool they are for", () => {
  report(skills.filter(({ name }) => !TOPIC.test(name)).map(({ name }) => name));
});

runTest("skills have no text that only works in Claude Code", () => {
  report(skills.flatMap(({ name, body }) => {
    const texts = [["SKILL.md", body], ...walk(path.join(SKILLS, name))
      .filter(file => path.basename(file) !== "SKILL.md")
      .map(file => [path.relative(path.join(SKILLS, name), file), fs.readFileSync(file, "utf8")])];
    return texts.flatMap(([file, text]) => CLAUDE_ONLY.filter(([, pattern]) => pattern.test(text))
      .map(([label]) => `${name}/${file} has ${label}`));
  }));
});

runTest("skill files point only to files inside the same folder", () => {
  let checked = 0;
  const problems = skills.flatMap(({ name }) => {
    const folder = path.join(SKILLS, name);
    return walk(folder).filter(file => file.endsWith(".md")).flatMap(file => {
      const text = fs.readFileSync(file, "utf8");
      const links = [...text.matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)/g)].map(match => path.resolve(path.dirname(file), match[1]));
      const mentions = [...text.matchAll(/(?<![\w./-])(?:scripts|references?|assets)\/[\w./-]*\w/g)].map(match => path.join(folder, match[0]));
      return [...links, ...mentions].filter(target => {
        checked++;
        return !target.startsWith(folder + path.sep) || !fs.existsSync(target);
      }).map(target => `${path.relative(ROOT, file)} points to ${path.relative(ROOT, target)}`);
    });
  });
  report(problems);
  return `${checked} references`;
});

runTest("long skills keep their detail in references", () => {
  report(skills.filter(({ body }) => body.split("\n").length > 200).map(({ name, body }) => `${name}: ${body.split("\n").length} lines`));
});

runTest("skill scripts run when the folder is copied alone", () => {
  let runs = 0;
  // Node.js reads .js files as ES modules inside a "type": "module" project, so test there too.
  for (const { name } of skills) {
    for (const packageJson of [null, { type: "module" }]) {
      withCopy(name, packageJson, copy => {
        const scripts = path.join(copy, "scripts");
        if (!fs.existsSync(scripts)) return;
        for (const script of fs.readdirSync(scripts).filter(file => /\.[cm]?js$/.test(file))) {
          const result = spawnSync(process.execPath, [path.join("scripts", script), "--help"], { cwd: copy, encoding: "utf8" });
          if (result.status !== 0 || !/^Usage:/m.test(result.stdout)) {
            throw new Error(`${name}/scripts/${script}: ${(result.stderr || result.stdout).trim().slice(0, 200)}`);
          }
          runs++;
        }
      });
    }
  }
  return `${runs} runs`;
});

runTest("old command names start the renamed skill", () => {
  report(Object.entries(OLD_NAMES).flatMap(([oldName, newName]) => {
    const command = path.join(ROOT, "commands", `${oldName}.md`);
    if (!skills.some(({ name }) => name === newName)) return [`no skill named ${newName}`];
    if (!fs.existsSync(command)) return [`commands/${oldName}.md is missing`];
    const text = fs.readFileSync(command, "utf8");
    return text.includes(`\`${newName}\``) && text.includes("$ARGUMENTS") && text.includes("disable-model-invocation: true")
      ? [] : [`commands/${oldName}.md does not pass the request to ${newName}`];
  }));
});

runTest("slash commands in the docs exist", () => {
  const known = new Set([
    ...skills.map(({ name }) => name),
    ...fs.readdirSync(path.join(ROOT, "commands")).map(file => path.basename(file, ".md"))
  ]);
  const files = [path.join(ROOT, "README.md"), ...["commands", "agents", "hooks"].flatMap(dir => walk(path.join(ROOT, dir)))];
  report(files.flatMap(file => [...fs.readFileSync(file, "utf8").matchAll(new RegExp(`/${PLUGIN.name}:([a-z0-9-]+)`, "g"))]
    .filter(match => !known.has(match[1])).map(match => `${path.relative(ROOT, file)}: ${match[0]}`)));
});

runTest("the portable plugin.json matches the Claude Code one", () => {
  const portable = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"));
  const allowed = ["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"];
  report([
    ...Object.keys(portable).filter(key => !allowed.includes(key)).map(key => `unknown field ${key}`),
    ...(portable.$schema === "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json" ? [] : ["wrong $schema"]),
    ...["name", "version", "description", "author", "homepage", "repository", "license", "keywords"]
      .filter(key => JSON.stringify(portable[key]) !== JSON.stringify(PLUGIN[key])).map(key => `${key} differs`)
  ]);
  return portable.version;
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
