// Watchdog ("Bekçi"): runs right after the daily data job and checks what
// people used to find by hand - broken data, a weak ranking, a paywall leak,
// changed database access rules, missing email DNS. It also stores one
// unchangeable copy of today's scores (score_history) for the track record.
//
// Writes watchdog-report.md and exits 1 when a check fails, so the workflow
// can open a GitHub issue (GitHub emails the owner).
//
// This repository is public, and so are its issues and logs. Security checks
// therefore report only their code (S1, S2) - never table names, product
// names or anything that would help someone exploit a problem.
//
// Needs: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import { resolveTxt, resolveMx, resolveCname } from "node:dns/promises";

const SITE = (process.argv[2] || "https://ukviralradar.com").replace(/\/$/, "");
const DOMAIN = "ukviralradar.com";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

const failed = []; // { code, level, text }
const warned = [];
const passed = [];
const fail = (code, level, text) => failed.push({ code, level, text });
const warn = (code, text) => warned.push({ code, text });
const pass = (code, text) => passed.push({ code, text });

function finish() {
  const lines = [`# Watchdog report - ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, ""];
  if (failed.length === 0) lines.push("All checks passed.", "");
  if (failed.length) {
    lines.push("## Failed", "");
    for (const f of failed) lines.push(`- **${f.level} ${f.code}** ${f.text}`);
    lines.push("");
  }
  if (warned.length) {
    lines.push("## Warnings", "");
    for (const w of warned) lines.push(`- ${w.code} ${w.text}`);
    lines.push("");
  }
  lines.push("## Passed", "");
  for (const p of passed) lines.push(`- ${p.code} ${p.text}`);
  writeFileSync("watchdog-report.md", lines.join("\n") + "\n");
  console.log(lines.join("\n"));
  process.exit(failed.length ? 1 : 0);
}

if (!url || !key) {
  fail("W0", "P1", "Watchdog could not start: database settings are missing in the workflow.");
  finish();
}
const supabase = createClient(url, key);

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const share = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const isNum = (v) => typeof v === "number" && !isNaN(v);

// ---------- Data quality ----------
const { data: products, error } = await supabase
  .from("products")
  .select("name, viral_score, search_growth, youtube_growth, wiki_growth, ebay_listing_count, last_updated");

if (error || !products || products.length === 0) {
  fail("D0", "P1", "The product list could not be read from the database.");
  finish();
}

const total = products.length;
const now = Date.now();
// 6 hours right after the data job; the in-between runs pass FRESH_HOURS=30.
const FRESH_HOURS = Number(process.env.FRESH_HOURS) || 6;
const fresh = products.filter((p) => p.last_updated && now - new Date(p.last_updated).getTime() < FRESH_HOURS * 3600 * 1000).length;
if (fresh / total < 0.8) fail("D1", "P1", `Only ${fresh} of ${total} products were updated in the last ${FRESH_HOURS} hours - the daily data job did not finish.`);
else if (fresh < total) warn("D1", `${total - fresh} of ${total} products were not updated within ${FRESH_HOURS} hours.`);
else pass("D1", `All ${total} products updated within ${FRESH_HOURS} hours.`);

const scores = products.map((p) => p.viral_score).filter(isNum);
const zeros = scores.filter((s) => s === 0).length;
if (share(zeros, total) > 30) fail("D2", "P2", `${zeros} of ${total} products score 0 (${share(zeros, total)}%, limit 30%) - the ranking is not useful today. Check the score formula and the growth figures.`);
else pass("D2", `${zeros} of ${total} products score 0 (${share(zeros, total)}%).`);

const spread = scores.length ? Math.max(...scores) - Math.min(...scores) : 0;
if (spread < 10) fail("D3", "P2", `Scores span only ${spread} points - products cannot be told apart.`);
else pass("D3", `Scores span ${spread} points (highest ${Math.max(...scores)}).`);

const searchVals = products.map((p) => p.search_growth).filter(isNum);
if (searchVals.length >= 10) {
  const med = Math.round(median(searchVals));
  if (Math.abs(med) > 30) fail("D4", "P2", `Median search growth is ${med}% across the watchlist (limit +/-30%). Unrelated products rarely move together like this - suspect a measurement bias.`);
  else pass("D4", `Median search growth is ${med}%.`);
} else {
  warn("D4", `Too few search figures (${searchVals.length}) to judge a bias.`);
}

for (const [code, field, label, limit] of [
  ["D5a", "search_growth", "Google Trends", 40],
  ["D5b", "youtube_growth", "YouTube", 40],
  ["D5c", "ebay_listing_count", "eBay UK", 40],
  ["D5d", "wiki_growth", "Wikipedia", 70],
]) {
  const missing = products.filter((p) => !isNum(p[field])).length;
  if (share(missing, total) > limit) fail(code, "P2", `${label}: no figure for ${missing} of ${total} products (${share(missing, total)}%, limit ${limit}%). The source may be blocked, over quota or misconfigured.`);
  else pass(code, `${label}: ${total - missing} of ${total} products have a figure.`);
}

// Each product costs 200 YouTube quota units a run; the free daily quota is 10,000.
const quota = total * 200;
if (quota > 9000) fail("D6", "P2", `One run now needs ${quota} YouTube quota units (free limit 10,000). Add no more products until the lookups are reduced.`);
else if (quota > 7000) warn("D6", `One run uses ${quota} of 10,000 YouTube quota units (${share(quota, 10000)}%) - a second run on the same day will lose YouTube data.`);
else pass("D6", `One run uses ${quota} of 10,000 YouTube quota units.`);

// ---------- Track record: one unchangeable copy of today's scores ----------
const day = new Date().toISOString().slice(0, 10);
// Only once today's data run has finished. A watchdog run in the small hours
// (before the 08:10 data run) used to save yesterday's scores under today's
// date, and because the first copy of the day stands, the real figures were
// then never stored for that day.
const updatedToday = products.filter((p) => p.last_updated && String(new Date(p.last_updated).toISOString()).slice(0, 10) === day).length;
if (updatedToday / total < 0.8) {
  pass("H1", `Score history for ${day} not saved yet: waiting for today's data run (${updatedToday} of ${total} products updated today).`);
} else {
  const rows = products.map((p) => ({
    product_name: p.name,
    day,
    viral_score: isNum(p.viral_score) ? p.viral_score : null,
    search_growth: isNum(p.search_growth) ? p.search_growth : null,
    youtube_growth: isNum(p.youtube_growth) ? p.youtube_growth : null,
    wiki_growth: isNum(p.wiki_growth) ? p.wiki_growth : null,
    ebay_listing_count: isNum(p.ebay_listing_count) ? p.ebay_listing_count : null,
  }));
  // ignoreDuplicates: the first copy of the day stands; a re-run never rewrites history.
  const { error: histError } = await supabase.from("score_history").upsert(rows, { onConflict: "product_name,day", ignoreDuplicates: true });
  if (histError) fail("H1", "P2", "Today's scores could not be saved to the score history.");
  else pass("H1", `Score history saved for ${day}.`);
}

// ---------- Security (codes only - this report is public) ----------
try {
  const approved = JSON.parse(readFileSync(new URL("../audit/approved-db.json", import.meta.url), "utf8"));
  const { data: snap, error: snapError } = await supabase.rpc("audit_snapshot");
  if (snapError || !snap) {
    fail("S1", "P1", "Security check S1 could not run.");
  } else {
    const norm = (list) => JSON.stringify([...list].map((x) => (typeof x === "string" ? x : `${x.t}|${x.n}|${x.c}|${x.r}|${x.q}|${x.w}`)).sort());
    const liveGrants = (snap.grants || []).map((g) => `${g.t}|${g.g}|${g.p}`);
    const same =
      norm(snap.policies || []) === norm(approved.policies) &&
      norm(snap.rls_off || []) === norm(approved.rls_off) &&
      norm(liveGrants) === norm(approved.grants);
    if (same) pass("S1", "Database access rules match the approved copy.");
    else fail("S1", "P1", "Security check S1 failed: database access rules differ from the approved copy. Details are withheld here because this report is public.");
  }
} catch {
  fail("S1", "P1", "Security check S1 could not run.");
}

async function getPage(path) {
  try {
    const res = await fetch(SITE + path, { headers: { "User-Agent": "UKViralRadar-Watchdog/1.0", "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(30000) });
    return { status: res.status, html: (await res.text()).toLowerCase() };
  } catch {
    return { status: 0, html: "" };
  }
}

// Same order as the site: score high to low, then name.
const ranked = [...products].filter((p) => p.last_updated).sort((a, b) => (b.viral_score ?? 0) - (a.viral_score ?? 0) || String(a.name).localeCompare(String(b.name)));
const top3 = ranked.slice(0, 3);
const cutScore = top3.length === 3 ? top3[2].viral_score ?? 0 : null;
// Products tied with third place are left out, so a tie can never raise a false alarm.
const locked = cutScore === null ? [] : ranked.slice(3).filter((p) => (p.viral_score ?? 0) < cutScore);

const dash = await getPage("/dashboard");
if (dash.status !== 200) {
  fail("A1", "P1", `The rankings page returned ${dash.status || "no response"} to a visitor who is not logged in.`);
} else {
  const leaked = locked.filter((p) => dash.html.includes(String(p.name).toLowerCase())).length;
  if (leaked > 0) fail("S2", "P1", "Security check S2 failed: paid content is visible without an account. Details are withheld here because this report is public.");
  else pass("S2", `No paid product name appears on the public rankings page (${locked.length} names checked).`);
  const shown = top3.filter((p) => dash.html.includes(String(p.name).toLowerCase())).length;
  if (top3.length === 3 && shown < 2) fail("C1", "P2", `The public rankings page shows only ${shown} of today's top 3 products.`);
  else pass("C1", `The public rankings page shows ${shown} of today's top 3.`);
}

const home = await getPage("/");
if (home.status !== 200) {
  fail("A2", "P1", `The homepage returned ${home.status || "no response"}.`);
} else {
  // The homepage is cached for up to an hour, so just after a data run it can
  // still show the PREVIOUS top 3. Those names were free then, so they are not
  // a leak. Recent free names are read from the score history (last 3 days).
  const recentFree = new Set();
  try {
    const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const { data: hist } = await supabase.from("score_history").select("product_name, day, viral_score").gte("day", since).lt("day", day);
    const byDay = {};
    for (const row of hist || []) (byDay[row.day] = byDay[row.day] || []).push(row);
    for (const rowsOfDay of Object.values(byDay)) {
      rowsOfDay.sort((x, y) => (y.viral_score ?? 0) - (x.viral_score ?? 0) || String(x.product_name).localeCompare(String(y.product_name)));
      const third = rowsOfDay[2] ? rowsOfDay[2].viral_score ?? 0 : null;
      // Everything tied with third place counts as "may have been shown".
      for (const row of rowsOfDay) if (third !== null && (row.viral_score ?? 0) >= third) recentFree.add(String(row.product_name).toLowerCase());
    }
  } catch {
    // No history yet: fall through with an empty set.
  }
  const onHome = locked.filter((p) => home.html.includes(String(p.name).toLowerCase()));
  const leakedHome = onHome.filter((p) => !recentFree.has(String(p.name).toLowerCase())).length;
  if (leakedHome > 0) fail("S3", "P1", "Security check S3 failed. Details are withheld here because this report is public.");
  else if (onHome.length > 0) pass("S3", `The homepage still shows ${onHome.length} of the previous top 3 (it refreshes hourly); no other paid product name appears.`);
  else pass("S3", "No paid product name appears on the homepage.");
  // The homepage refreshes hourly, so right after a data run it may still show
  // yesterday's top 3 - a warning, not a failure.
  const shownHome = top3.filter((p) => home.html.includes(String(p.name).toLowerCase())).length;
  if (shownHome === 0) warn("C2", "The homepage shows none of today's top 3 yet (it refreshes hourly). If this repeats tomorrow, the live preview is broken.");
  else pass("C2", `The homepage shows ${shownHome} of today's top 3.`);
}

// ---------- Email DNS ----------
async function dnsCheck(code, label, fn) {
  try {
    if (await fn()) pass(code, `${label} is in place.`);
    else fail(code, "P1", `${label} is missing or wrong - emails may not be delivered.`);
  } catch {
    fail(code, "P1", `${label} could not be found - emails may not be delivered.`);
  }
}
await dnsCheck("E1", "Email signing record (DKIM)", async () => (await resolveTxt(`resend._domainkey.${DOMAIN}`)).some((r) => r.join("").includes("p=")));
await dnsCheck("E2", "Email policy record (DMARC)", async () => (await resolveTxt(`_dmarc.${DOMAIN}`)).some((r) => r.join("").toLowerCase().startsWith("v=dmarc1")));
await dnsCheck("E3", "Email return-path record", async () => (await resolveCname(`send.${DOMAIN}`)).length > 0);
await dnsCheck("E4", "Incoming mail record (MX) for info@", async () => (await resolveMx(DOMAIN)).length > 0);

finish();
