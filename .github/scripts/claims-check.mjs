// Claims check: counts strong marketing words in the site's own pages and
// compares them with the approved register (.github/audit/claims.json).
// A NEW or EXTRA occurrence fails the check, so every new claim ("live",
// "best", "guaranteed", a number of users...) is looked at by a person before
// it stays on the site. Fewer occurrences than registered is fine.
//
//   node .github/scripts/claims-check.mjs            check
//   node .github/scripts/claims-check.mjs --write    re-approve the current state
//
// Why: UK advertising rules expect a trader to hold evidence for objective
// claims. This is a detector only - it does not decide whether a claim is true.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const registerPath = join(root, ".github/audit/claims.json");

const TERMS = {
  live: /\blive\b/gi,
  "real-time": /\breal[- ]time\b/gi,
  guarantee: /\bguarantee[ds]?\b/gi,
  best: /\bbest\b/gi,
  "number-one": /#1\b|\bnumber one\b|\bno\.\s?1\b/gi,
  proven: /\bproven\b/gi,
  instant: /\binstant(ly)?\b/gi,
  "counted-people": /\b\d[\d,]*\+?\s+(users|customers|sellers|subscribers|members)\b/gi,
  "money-outcome": /\b(make|earn)\s+(money|£|\$)/gi,
  "struck-price": /line-through/gi,
};

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

// Only text a visitor can read: comments and import lines are removed first.
function visible(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ")
    .replace(/\s\/\/ .*$/gm, " ")
    .replace(/^\s*import .*$/gm, " ")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, " ");
}

const counts = {};
for (const file of files(join(root, "app"))) {
  const rel = relative(root, file).replace(/\\/g, "/");
  if (rel.startsWith("app/api/") || rel.startsWith("app/admin/")) continue; // not public pages
  const text = visible(readFileSync(file, "utf8"));
  for (const [term, re] of Object.entries(TERMS)) {
    const n = (text.match(re) || []).length;
    if (n) counts[`${rel} :: ${term}`] = n;
  }
}

if (process.argv.includes("--write")) {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(registerPath, JSON.stringify({ _comment: "Approved occurrences of strong marketing words, per file. Re-approve with: node .github/scripts/claims-check.mjs --write (only after a person has checked each new claim is true and can be evidenced).", approved: sorted }, null, 1) + "\n");
  console.log(`Register written: ${Object.keys(sorted).length} entries.`);
  process.exit(0);
}

const approved = JSON.parse(readFileSync(registerPath, "utf8")).approved || {};
const problems = [];
for (const [key, n] of Object.entries(counts)) {
  const was = approved[key] || 0;
  if (n > was) problems.push(`${key}: ${n} now, ${was} approved`);
}
if (problems.length) {
  console.log("CLAIMS CHECK: FAIL - new strong wording that nobody has approved yet:\n");
  for (const p of problems) console.log(" - " + p);
  console.log("\nCheck each one is true and can be evidenced, then re-approve with --write.");
  process.exit(1);
}
console.log(`CLAIMS CHECK: PASS (${Object.keys(counts).length} registered occurrences, nothing new).`);
