// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
// Opens a served standalone build in Chromium and checks what verify-site.mjs cannot: each app
// starts with browser storage, exports a backup, restores a changed backup through the UI, keeps
// the change after a reload, loads nothing its Content-Security-Policy blocks, and hides local-only
// full-stack links on a public host. Where a map file fails to load, it prints every request the
// page lost, and accepts the app only if a later page load drew the map.
// Usage: node scripts/verify-site-browser.mjs <url>
// CHROMIUM_PATH selects a browser binary; CHROMIUM_ARGS is a JSON array of extra launch flags.
import { chromium } from 'playwright';
import { appendFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPS } from './verify-site.mjs';
import { isArcgisEvalTest } from './content-security-policy.mjs';
import { recordPage, sortErrors } from './page-log.mjs';

const target = process.argv[2];
if (!target) { console.error('Usage: node scripts/verify-site-browser.mjs <url>'); process.exit(2); }
const base = new URL(target.endsWith('/') ? target : `${target}/`);
const local = ['localhost', '127.0.0.1'].includes(base.hostname);
// The check opens each app, restores a backup (which reloads it) and reloads it once more. Any
// further page load is the app reloading itself after losing a map file.
const OWN_LOADS = 3;
const failures = [], notes = [], rows = [];
const fail = (app, message) => failures.push(`${app}: ${message}`);
const folder = await mkdtemp(join(tmpdir(), 'geolab-site-check-'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: JSON.parse(process.env.CHROMIUM_ARGS || '[]') });

// Changes the first name or title in the first record collection, keeping record shapes valid.
function mark(state, marker) {
  for (const [key, value] of Object.entries(state)) {
    if (!Array.isArray(value) || !value.length) continue;
    const field = ['name', 'title'].find(name => typeof value[0]?.[name] === 'string');
    if (field) { value[0][field] = marker; return `${key}[0].${field}`; }
  }
  return null;
}
const storedText = (page, app) => page.evaluate(id => new Promise((resolve, reject) => {
  const opening = indexedDB.open(`geolab-standalone-${id}-v1`);
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const store = opening.result.transaction('data').objectStore('data');
    const values = store.getAll(), meta = store.get('meta');
    values.onsuccess = () => { meta.onsuccess = () => resolve({ text: JSON.stringify(values.result), revision: meta.result?._revision || 0 }); };
  };
}), app);
const saved = page => page.getByText('Saved in this browser (IndexedDB)').waitFor({ timeout: 90000 });
// Collects every Content-Security-Policy report from a context's pages, across reloads.
async function recordPolicyReports(context) {
  const reports = [];
  await context.exposeBinding('reportPolicyViolation', (_source, report) => { reports.push(report); });
  await context.addInitScript(() => document.addEventListener('securitypolicyviolation', event => {
    globalThis.reportPolicyViolation({ effectiveDirective: event.effectiveDirective, blockedURI: event.blockedURI, sourceFile: event.sourceFile });
  }));
  return reports;
}
const scripts = new Map();
const scriptText = url => {
  if (!url) return Promise.resolve('');
  if (!scripts.has(url)) scripts.set(url, fetch(url).then(response => response.text()).catch(() => ''));
  return scripts.get(url);
};
// Describes what a page actually showed, so a failure on a remote host can be diagnosed from the log.
async function describe(page, log) {
  const title = await page.title().catch(() => '');
  const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
  const consoleErrors = log.consoleErrors.slice(0, 6).map(message => `\n  console: ${message}`).join('');
  return `at ${page.url()} title "${title}" text "${text}"${lost(log)}${consoleErrors}`;
}
const lost = log => log.lostRequests().map(line => `\n  ${line}`).join('');
// The map or scene loads its libraries, data and tiles after the page is saved. Waits until it has
// been on screen (or its error has, where the runner has no WebGL) for three seconds, which covers
// those loads, and until an app that lost a map file has reloaded itself.
async function mapSettled(page) {
  const deadline = Date.now() + 45000;
  for (let steady = 0; steady < 3 && Date.now() < deadline;) {
    await page.waitForTimeout(1000);
    // Counting fails while the page reloads.
    const [drawn, missing] = await Promise.all([page.locator('canvas, .map-error:not(.map-files-error), .corridor-webgl-error').count(), page.locator('.map-files-error').count()]).catch(() => [0, 0]);
    steady = drawn && !missing ? steady + 1 : 0;
  }
}

try {
  {
    const page = await browser.newPage();
    const log = recordPage(page);
    try {
      const response = await page.goto(base.href);
      const originals = await page.locator('[data-port]').count();
      const hostedTip = await page.locator('[data-hosted]').count();
      if (!local && (originals || !hostedTip)) fail('gallery', `public host shows ${originals} local full-stack links and ${hostedTip} hosted notes (HTTP ${response?.status()}) ${await describe(page, log)}`);
      rows.push(['gallery', 'opened', local ? 'local host variant' : `hosted variant (${originals} local links)`, '—', '—']);
    } catch (error) {
      fail('gallery', `${error.message.split('\n')[0]} ${await describe(page, log)}`);
    } finally {
      await page.close();
    }
  }
  for (const app of APPS) {
    const context = await browser.newContext({ acceptDownloads: true });
    const reports = await recordPolicyReports(context);
    const page = await context.newPage();
    const log = recordPage(page);
    try {
      await page.goto(new URL(`${app}/`, base).href);
      await saved(page);
      const fullStackLinks = await page.getByRole('link', { name: 'Open full-stack version' }).count();
      if (!local && fullStackLinks) fail(app, 'public host shows the local full-stack link');

      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export local backup' }).click()]);
      const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
      if (backup.app !== app || backup.format !== 'geospatial-web-lab-standalone-backup') { fail(app, 'downloaded backup has the wrong app or format'); continue; }

      const marker = `Live site check ${Date.now()}`;
      const field = mark(backup.state, marker);
      if (!field) { fail(app, 'no record with a name or title to change'); continue; }
      const file = join(folder, `${app}.json`);
      await writeFile(file, JSON.stringify(backup));
      const before = (await storedText(page, app)).revision;
      await page.getByLabel('Backup file').setInputFiles(file);
      await page.getByRole('alertdialog', { name: 'Restore standalone backup' }).waitFor();
      await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Restore backup' }).click()]);
      await saved(page);
      await page.reload();
      await saved(page);
      await mapSettled(page);
      await saved(page);
      const after = await storedText(page, app);
      if (!after.text.includes(marker)) fail(app, `restored ${field} was not kept after a reload`);
      if (after.revision <= before) fail(app, `stored revision did not advance (${before} -> ${after.revision})`);
      const shown = await page.getByText(marker).first().isVisible().catch(() => false);
      const canvases = await page.locator('canvas').count();
      // The app catches some lost files itself, so its message counts as well as uncaught errors.
      const missing = await page.locator('.map-files-error').count() > 0, reloads = log.load - OWN_LOADS;
      const { recovered, failed } = sortErrors(log.errors, { load: log.load, drawn: canvases > 0 && !await page.locator('.map-error').count() });
      const messages = [...new Set(failed.map(error => error.message))].join(' | ').slice(0, 500);
      if (missing) fail(app, `map files did not load after ${reloads} automatic reload${reloads === 1 ? '' : 's'}${messages ? `: ${messages}` : ''}${lost(log)}`);
      else if (failed.length) fail(app, `uncaught page errors: ${messages}${lost(log)}`);
      else if (recovered.length || reloads > 0) notes.push(`${app}: map files failed to load, and a later page load drew the map (the app reloaded itself ${reloads} time${reloads === 1 ? '' : 's'}).${lost(log)}`);
      // ArcGIS's test of whether eval is allowed is the only report a working app makes.
      const blocked = [];
      for (const report of reports) if (!isArcgisEvalTest(report, await scriptText(report.sourceFile))) blocked.push(`${report.effectiveDirective} ${report.blockedURI || 'inline'}`);
      if (blocked.length) fail(app, `Content-Security-Policy blocked ${[...new Set(blocked)].join(', ').slice(0, 300)}`);
      rows.push([app, 'saved, exported, restored, reloaded', `${field} kept${shown ? ' and shown' : ''}; revision ${before} -> ${after.revision}`, `${canvases} canvas${canvases === 1 ? '' : 'es'}`, `${reports.length - blocked.length} ArcGIS eval test${reports.length - blocked.length === 1 ? '' : 's'}${blocked.length ? `, ${blocked.length} blocked` : ''}`]);
    } catch (error) {
      fail(app, `${error.message.split('\n')[0]} ${await describe(page, log)}${log.errors.length ? `\n  page errors: ${log.errors.map(error => error.message).join(' | ').slice(0, 300)}` : ''}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}

const table = ['### Browser check of ' + base.href, '', '| App | Workflow | Result | Map or scene canvases | Policy reports |', '| --- | --- | --- | --- | --- |', ...rows.map(row => `| ${row.join(' | ')} |`), ''].join('\n');
console.log(table);
for (const text of notes) console.log(`NOTE ${text}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, [table, ...[...failures, ...notes].map(text => `\`\`\`\n${text}\n\`\`\`\n`)].join('\n') + '\n');
for (const failure of failures) console.error(`FAIL ${failure}`);
if (failures.length) process.exitCode = 1;
else console.log('Gallery and all five apps passed the browser check.');
