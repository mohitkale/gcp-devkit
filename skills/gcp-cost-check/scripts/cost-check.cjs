#!/usr/bin/env node
// Read-only cost check for one Google Cloud project. It lists resources and Google's own
// recommendations, then reports what looks idle or oversized. It never changes anything.
const { spawn } = require("child_process");
const fs = require("fs");

const TIMEOUT_MS = 60000;
const PARALLEL = 4;
const MONTH_SECONDS = 2592000;
const SAFE_VALUE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

// Each entry says which API must be on, how to list the resources, and which recommenders cover them.
const SERVICES = [
  { id: "vms", label: "VMs", api: "compute.googleapis.com", list: ["compute", "instances", "list"], location: item => lastPart(item.zone),
    recommenders: ["google.compute.instance.IdleResourceRecommender", "google.compute.instance.MachineTypeRecommender"] },
  { id: "disks", label: "disks", api: "compute.googleapis.com", list: ["compute", "disks", "list"], location: item => lastPart(item.zone || item.region),
    recommenders: ["google.compute.disk.IdleResourceRecommender"] },
  { id: "addresses", label: "IP addresses", api: "compute.googleapis.com", list: ["compute", "addresses", "list"], location: item => lastPart(item.region) || "global",
    recommenders: ["google.compute.address.IdleResourceRecommender"] },
  { id: "sql", label: "Cloud SQL instances", api: "sqladmin.googleapis.com", list: ["sql", "instances", "list"], location: item => item.region,
    recommenders: ["google.cloudsql.instance.IdleRecommender", "google.cloudsql.instance.OverprovisionedRecommender"] },
  { id: "run", label: "Cloud Run services", api: "run.googleapis.com", list: ["run", "services", "list"],
    location: item => ((item.metadata || {}).labels || {})["cloud.googleapis.com/location"], recommenders: ["google.run.service.CostRecommender"] },
  { id: "gke", label: "GKE clusters", api: "container.googleapis.com", list: ["container", "clusters", "list"], location: item => item.location,
    recommenders: ["google.container.DiagnosisRecommender"] }
];

const ADVICE = {
  "google.compute.instance.IdleResourceRecommender": ["Idle VM", "Ask the owner, then stop it. A stopped VM still pays for its disks and reserved IP addresses."],
  "google.compute.instance.MachineTypeRecommender": ["Oversized VM", "Google looks at the last 8 days only. Check for monthly peaks first. Changing the size needs a restart."],
  "google.compute.disk.IdleResourceRecommender": ["Idle disk", "Take a snapshot before deleting it, because a deleted disk cannot be restored."],
  "google.compute.address.IdleResourceRecommender": ["Idle IP address", "Check DNS records and allow lists. You may not get the same address back."],
  "google.cloudsql.instance.IdleRecommender": ["Idle Cloud SQL instance", "Ask the owner and take a backup. A stopped instance still pays for storage and IP addresses."],
  "google.cloudsql.instance.OverprovisionedRecommender": ["Oversized Cloud SQL instance", "Check peak load first. Changing the size can interrupt connections."],
  "google.run.service.CostRecommender": ["Cloud Run cost setting", "Compare the CPU setting with your traffic, and check for work that runs between requests."],
  "google.container.DiagnosisRecommender": ["GKE cluster", "Check scheduled jobs and other teams' workloads before you resize or delete a cluster."]
};

function lastPart(value) {
  return String(value || "").split("/").pop();
}

function parseArgs(argv) {
  const options = { project: "", fixture: "" };
  for (let index = 2; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--project" || arg === "--fixture") {
      if (!argv[index + 1]) throw new Error(`${arg} needs a value`);
      options[arg.slice(2)] = argv[++index];
    } else throw new Error(`unknown option: ${arg}`);
  }
  if (options.project && !SAFE_VALUE.test(options.project)) throw new Error("the project id has characters that are not allowed");
  return options;
}

function gcloud(args, fixture) {
  if (fixture) {
    const hit = fixture.commands[args.filter(arg => !/^--(project|format)=/.test(arg)).join(" ")];
    if (!hit) return Promise.resolve({ status: 0, stdout: "[]", stderr: "" });
    return Promise.resolve({ status: hit.status || 0, stdout: typeof hit.stdout === "string" ? hit.stdout : JSON.stringify(hit.stdout || []), stderr: hit.stderr || "" });
  }
  return new Promise(resolve => {
    // gcloud is a .cmd file on Windows, which needs a shell. Every argument is fixed or matches SAFE_VALUE.
    const child = spawn("gcloud", args, {
      env: { ...process.env, CLOUDSDK_CORE_DISABLE_PROMPTS: "1" },
      shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"], timeout: TIMEOUT_MS, windowsHide: true
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", error => resolve({ status: 127, stdout: "", stderr: error.code === "ENOENT" ? "gcloud is not installed or not on PATH" : error.message }));
    child.on("close", status => resolve({ status: status === null ? 1 : status, stdout, stderr: status === null ? "gcloud took too long" : stderr }));
  });
}

async function inParallel(tasks) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  }));
  return results;
}

function firstError(result) {
  return result.stderr.split("\n").map(line => line.trim()).find(Boolean) || `gcloud exited with status ${result.status}`;
}

function monthlySaving(recommendation) {
  const projection = (recommendation.primaryImpact || {}).costProjection;
  if (!projection || !projection.cost) return null;
  const amount = Number(projection.cost.units || 0) + Number(projection.cost.nanos || 0) / 1e9;
  const seconds = parseFloat(projection.duration);
  if (!(amount < 0) || !(seconds > 0)) return null;
  return { amount: -amount * MONTH_SECONDS / seconds, currency: projection.cost.currencyCode || "" };
}

function targetOf(recommendation) {
  const operations = ((recommendation.content || {}).operationGroups || []).flatMap(group => group.operations || []);
  const operation = operations.find(item => item.resource && !item.resource.includes("$") && !/\/snapshots\//.test(item.resource));
  return operation ? lastPart(operation.resource) : "";
}

function readRecommendation(service, recommender, location, recommendation) {
  const impact = recommendation.primaryImpact || {};
  const isIdle = /IDLE|OVERPROVISION/i.test(recommendation.recommenderSubtype || "");
  if ((recommendation.stateInfo || {}).state && recommendation.stateInfo.state !== "ACTIVE") return null;
  if (impact.category !== "COST" && !isIdle) return null;
  const [title, before] = ADVICE[recommender];
  return { service: service.id, name: targetOf(recommendation), location, title, detail: recommendation.description || "", before, saving: monthlySaving(recommendation) };
}

// Things that cost money and can be seen without the Recommender API.
function readInventory(service, items) {
  const found = [];
  const add = (item, title, detail, before) => found.push({ service: service.id, name: item.name, location: service.location(item), title, detail, before, saving: null });
  for (const item of items) {
    if (service.id === "vms" && item.status === "TERMINATED") {
      add(item, "Stopped VM", `Stopped${item.lastStopTimestamp ? ` since ${item.lastStopTimestamp.slice(0, 10)}` : ""}, but its disks and reserved IP addresses are still billed.`,
        "Ask the owner whether it will be started again. Take snapshots before you delete anything.");
    }
    if (service.id === "disks" && (item.users || []).length === 0) {
      add(item, "Unattached disk", `${item.sizeGb} GB, not attached to any VM${item.lastDetachTimestamp ? ` since ${item.lastDetachTimestamp.slice(0, 10)}` : ""}.`,
        "Kubernetes volumes can be unattached for a while. Check who owns it, then take a snapshot before deleting it.");
    }
    if (service.id === "addresses" && item.status === "RESERVED" && item.addressType !== "INTERNAL") {
      add(item, "Unused external IP address", "Reserved but not in use. Google charges more for an unused address than for one in use.",
        "Check DNS records and allow lists. You may not get the same address back.");
    }
    if (service.id === "sql" && (item.settings || {}).activationPolicy === "NEVER") {
      add(item, "Stopped Cloud SQL instance", "Stopped, but its storage and IP addresses are still billed.",
        "Ask the owner whether the data is still needed. Export it before you delete the instance.");
    }
  }
  return found;
}

function mergeFindings(fromRecommender, fromInventory) {
  const covered = new Set(fromRecommender.filter(item => item.name).map(item => `${item.service}/${item.location}/${item.name}`));
  const merged = [...fromRecommender, ...fromInventory.filter(item => !covered.has(`${item.service}/${item.location}/${item.name}`))];
  return merged.sort((a, b) => (b.saving ? b.saving.amount : -1) - (a.saving ? a.saving.amount : -1)
    || a.title.localeCompare(b.title) || String(a.name).localeCompare(String(b.name)));
}

// One resource can have two recommendations, such as stop it or shrink it. Only the larger saving counts.
function totalSavings(findings) {
  const best = new Map();
  findings.forEach((item, index) => {
    if (!item.saving) return;
    const key = item.name ? `${item.service}/${item.location}/${item.name}` : `unnamed/${index}`;
    if (!best.has(key) || best.get(key).amount < item.saving.amount) best.set(key, item.saving);
  });
  const totals = new Map();
  for (const { amount, currency } of best.values()) totals.set(currency, (totals.get(currency) || 0) + amount);
  return [...totals].map(([currency, amount]) => `${amount.toFixed(2)} ${currency}`.trim()).join(" and ");
}

function printReport(project, inventory, findings, notChecked) {
  console.log(`Cost check for ${project} (read-only)`);
  console.log(`Looked at: ${inventory.map(({ service, items }) => `${items.length} ${service.label}`).join(", ") || "nothing"}`);
  const total = totalSavings(findings);
  if (total) console.log(`Google's estimate: up to ${total} a month if every suggestion with a price fits`);
  console.log("\nWhat to look at:");
  if (findings.length === 0) console.log("- Nothing idle or oversized was found in the parts that were checked.");
  findings.forEach((item, index) => {
    const price = item.saving ? `up to ${item.saving.amount.toFixed(2)} ${item.saving.currency} a month`.replace(/ {2,}/g, " ") : "no price estimate";
    console.log(`${index + 1}. ${item.title}: ${item.name || "see details"} (${item.location}), ${price}`);
    console.log(`   What Google Cloud shows: ${item.detail}`);
    console.log(`   Before you act: ${item.before}`);
  });
  if (notChecked.length > 0) {
    console.log("\nNot checked:");
    for (const line of new Set(notChecked)) console.log(`- ${line}`);
  }
}

async function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    console.log("Usage: node scripts/cost-check.cjs [--project PROJECT_ID]");
    console.log("");
    console.log("Lists idle and oversized resources in one project. It only reads, and never turns on an API.");
    return;
  }
  const fixture = options.fixture ? JSON.parse(fs.readFileSync(options.fixture, "utf8")) : null;
  let project = options.project;
  if (!project) {
    const current = await gcloud(["config", "get-value", "project"], fixture);
    project = current.stdout.trim();
    if (current.status !== 0) throw new Error(firstError(current));
    if (!SAFE_VALUE.test(project)) throw new Error("no active project. Pass --project PROJECT_ID");
  }
  const common = [`--project=${project}`, "--format=json"];

  // gcloud can offer to turn on an API that is off, so only APIs that are already on are used.
  const enabled = await gcloud(["services", "list", "--enabled", ...common], fixture);
  if (enabled.status !== 0) throw new Error(`could not see which APIs are on in ${project}: ${firstError(enabled)}`);
  const apis = new Set(JSON.parse(enabled.stdout).map(item => (item.config || {}).name || lastPart(item.name)));

  const notChecked = [];
  const available = SERVICES.filter(service => {
    if (apis.has(service.api)) return true;
    notChecked.push(`${service.label}: ${service.api} is off in this project`);
    return false;
  });
  const lists = await inParallel(available.map(service => () => gcloud([...service.list, ...common], fixture)));
  const inventory = [];
  available.forEach((service, index) => {
    if (lists[index].status !== 0) notChecked.push(`${service.label}: ${firstError(lists[index])}`);
    else inventory.push({ service, items: JSON.parse(lists[index].stdout || "[]") });
  });

  const queries = [];
  if (apis.has("recommender.googleapis.com")) {
    for (const { service, items } of inventory) {
      const locations = new Set(items.map(service.location).filter(location => location && SAFE_VALUE.test(location)));
      for (const location of locations) for (const recommender of service.recommenders) queries.push({ service, location, recommender });
    }
  } else if (inventory.some(({ items }) => items.length > 0)) {
    notChecked.push("idle and oversized suggestions: the Recommender API is off. An owner can turn on recommender.googleapis.com");
  }
  const answers = await inParallel(queries.map(({ location, recommender }) => () =>
    gcloud(["recommender", "recommendations", "list", `--location=${location}`, `--recommender=${recommender}`, ...common], fixture)));
  const recommended = [];
  queries.forEach(({ service, location, recommender }, index) => {
    if (answers[index].status !== 0) {
      notChecked.push(`${ADVICE[recommender][0]} suggestions in ${location}: ${firstError(answers[index])}`);
      return;
    }
    for (const recommendation of JSON.parse(answers[index].stdout || "[]")) {
      const finding = readRecommendation(service, recommender, location, recommendation);
      if (finding) recommended.push(finding);
    }
  });

  const listed = inventory.flatMap(({ service, items }) => readInventory(service, items));
  printReport(project, inventory, mergeFindings(recommended, listed), notChecked);
}

main().catch(error => {
  console.error(`Cost check failed: ${error.message}`);
  process.exitCode = 1;
});
