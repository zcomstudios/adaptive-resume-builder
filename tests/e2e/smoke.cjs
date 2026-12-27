'use strict';
// Browser smoke test (optional; needs Playwright: `npm i -D playwright && npx playwright install chromium`).
// Run: node tests/e2e/smoke.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { chromium } = require('playwright');

const URL = 'file://' + path.resolve(__dirname, '..', '..', 'index.html');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-e2e-'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:1400, height:950 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', d => d.accept());
  const text = () => page.textContent('#page');
  const pick = prefix => page.$eval('#variant-sel', (s, p) => [...s.options].find(o => o.text.startsWith(p)).value, prefix);

  await page.goto(URL);
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB);
  assert.equal((await page.$$('#variant-sel option')).length, 2, 'example has two variants');

  // the white of the resume page covers its margins, also with page-break guides on
  assert.ok(await page.$eval('#page', e => e.classList.contains('guides')));
  assert.match(await page.$eval('#page', e => getComputedStyle(e).backgroundClip), /border-box$/);

  // tailoring: the frontend variant picks the frontend summary
  await page.selectOption('#variant-sel', await pick('Frontend'));
  await page.waitForTimeout(250);
  assert.match(await text(), /Product-minded engineer/);

  // keyword coverage: equivalent wording is a match, filler is not listed
  await page.click('#tabs button:has-text("Target job")');
  const listing = page.locator('#tab-body textarea').first(), original = await listing.inputValue();
  await listing.fill('Build reliable systems on k8s. Snowflake required.');
  await page.waitForFunction(() => document.querySelector('#analysis')?.textContent.includes('snowflake'));
  assert.ok((await page.$$eval('#analysis .chip.hit', c => c.map(x => x.textContent))).includes('k8s (you wrote Kubernetes)'));
  assert.deepEqual(await page.$$eval('#analysis .chip.miss', c => c.map(x => x.textContent)), ['snowflake']);
  if (process.env.SHOT) await page.screenshot({ path:process.env.SHOT });
  await listing.fill(original);
  await page.waitForTimeout(400);

  // section arrows reorder this variant only; the order survives a reload and can be undone
  const heads = () => page.$$eval('#page h2', e => e.map(x => x.textContent));
  const other = await pick('Backend'), mine = await pick('Frontend');
  await page.click('#tabs button:has-text("Content")');
  const before = await heads();
  await page.locator('#tab-body > .card', { hasText:'Education' }).locator('> .head button[title^="Move up"]').click();
  await page.waitForTimeout(700);
  const after = await heads();
  assert.ok(after.indexOf('Education') < before.indexOf('Education'), 'section moved up');
  if (process.env.SHOT_ORDER) await page.screenshot({ path:process.env.SHOT_ORDER });
  await page.reload();
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB);
  assert.deepEqual(await heads(), after, 'order saved');
  await page.selectOption('#variant-sel', other);
  await page.waitForTimeout(250);
  assert.equal(await page.$('#own-order'), null, 'other variant keeps the shared order');
  await page.selectOption('#variant-sel', mine);
  await page.click('#own-order button:has-text("Use shared order")');
  await page.waitForTimeout(250);
  assert.deepEqual(await heads(), before);

  // mark applied -> application + snapshot
  await page.click('#btn-apply');
  await page.click('dialog button:has-text("Save & open tracker")');
  await page.waitForTimeout(300);
  assert.equal(await page.$$eval('#view-apps tbody tr', r => r.length), 1);

  // master edit in the Data view reaches the other variant, but not the snapshot
  await page.click('#views button:has-text("Data")');
  await page.fill('#view-data tbody tr td.wide textarea', 'E2E MASTER EDIT');
  await page.waitForTimeout(500);
  await page.click('#views button:has-text("Resume")');
  await page.selectOption('#variant-sel', await pick('Backend'));
  await page.waitForTimeout(250);
  assert.ok((await text()).includes('E2E MASTER EDIT'), 'edit propagates');
  await page.click('#views button:has-text("Applications")');
  await page.click('#view-apps tbody button:has-text("View")');
  await page.waitForTimeout(250);
  assert.ok(await page.isVisible('#snap-banner'));
  assert.ok(!(await text()).includes('E2E MASTER EDIT'), 'snapshot is frozen');

  // printed page count matches the on-screen indicator after "Fit 1 page"
  await page.click('#snap-banner button:has-text("Close")');
  await page.click('#btn-fit');
  await page.waitForTimeout(300);
  assert.equal(await page.textContent('#pages'), '1 page');
  await page.emulateMedia({ media:'print' });
  const pdf = await page.pdf({ path:path.join(tmp, 'resume.pdf'), preferCSSPageSize:true });
  await page.emulateMedia({ media:'screen' });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.equal(pages, 1, 'PDF has one page');

  // persistence
  await page.reload();
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB);
  assert.equal(await page.evaluate(() => DB.applications.length), 1);
  assert.equal(await page.evaluate(() => DB.snapshots.length), 1);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('e2e smoke: ok');
})().catch(e => { console.error(e); process.exit(1); });
