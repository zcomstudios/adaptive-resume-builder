'use strict';
// Unit tests for the DOM-free core (model, engine, renderer). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILES = ['util.js', 'model.js', 'engine.js', 'render.js', 'example.js'];
const EXPORTS = 'clone uid splitList toCSV parseCSV newDB newVariant newSection newItem newBullet newApplication normalizeDB importV1 migrateLegacy ' +
  'curVariant stateOf setState secCfg resolveParams itemsOf bulletsOf moveRecord deleteItem deleteSection duplicateItem duplicateVariant deleteVariant ' +
  'tagIndex renameTag deleteTag setStatus appStats bulletRows itemRows importBulletRows importItemRows BULLET_COLS ITEM_COLS ' +
  'analyze tailor coverage usage viewText renderResume makeFormatter pdfTitle exampleDB EXAMPLE_V1 EXAMPLE_JD_FRONTEND';

function load(){
  const src = FILES.map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n;\n')
    + `\n;({ ${EXPORTS.split(/\s+/).join(', ')} })`;
  return vm.runInNewContext(src, { console });
}
const C = load();
const fresh = () => C.exampleDB();
const backend = db => db.variants.find(v => v.name.startsWith('Backend'));
const frontend = db => db.variants.find(v => v.name.startsWith('Frontend'));

test('example converts into a normalized database with two variants', () => {
  const db = fresh();
  assert.equal(db.schema, 2);
  assert.equal(db.variants.length, 2);
  assert.equal(db.sections.length, 6);
  assert.ok(db.items.length >= 15);
  assert.ok(db.bullets.length >= 15);
  for (const b of db.bullets) assert.ok(db.items.some(i => i.id === b.itemId));
  // variants reference content, they do not copy it
  assert.equal(JSON.stringify(backend(db)).includes('Re-architected'), false);
});

test('one master edit propagates to every variant', () => {
  const db = fresh();
  const b = db.bullets.find(x => x.id === 'b11');
  b.text = 'EDITED ONCE';
  for (const v of db.variants){
    const view = C.tailor(db, v);
    const all = view.sections.flatMap(s => s.items.flatMap(i => i.bullets.map(x => x.text)));
    assert.ok(all.includes('EDITED ONCE'), v.name);
  }
});

test('variant override changes wording for that variant only', () => {
  const db = fresh();
  frontend(db).overrides.b11 = 'Frontend wording';
  const texts = v => C.tailor(db, v).sections.flatMap(s => s.items.flatMap(i => i.bullets.map(x => x.text)));
  assert.ok(texts(frontend(db)).includes('Frontend wording'));
  assert.ok(!texts(backend(db)).includes('Frontend wording'));
});

test('tailoring picks the summary variant matching the job listing', () => {
  const db = fresh();
  const summary = v => C.tailor(db, v).sections.find(s => s.sec.id === 'summary').items[0].it.id;
  assert.equal(summary(frontend(db)), 'sum-fe');
  backend(db).target.jobText = 'Backend engineer: Go, Kafka, distributed systems on AWS.';
  assert.equal(summary(backend(db)), 'sum-be');
});

test('pin forces inclusion, off excludes, archived hides unless pinned', () => {
  const db = fresh(), v = frontend(db);
  const ids = () => C.tailor(db, v).selected;
  C.setState(v, 'p3', 'pin');                 // projects maxItems = 2
  assert.ok(ids().has('p3'));
  C.setState(v, 'b23', 'off');
  assert.ok(!ids().has('b23'));
  const cert = db.items.find(i => i.id === 'c1');
  cert.archived = true;
  assert.ok(!ids().has('c1'));
  C.setState(v, 'c1', 'pin');
  assert.ok(ids().has('c1'));
});

test('section limits and per-variant enable flags apply', () => {
  const db = fresh(), v = backend(db);
  C.secCfg(v, 'exp').maxBullets = 1;
  const exp = C.tailor(db, v).sections.find(s => s.sec.id === 'exp');
  assert.ok(exp.items.every(i => i.bullets.length <= 1));
  C.secCfg(v, 'certs').enabled = false;
  assert.ok(!C.tailor(db, v).sections.some(s => s.sec.id === 'certs'));
  assert.ok(C.tailor(db, frontend(db)).sections.some(s => s.sec.id === 'certs'));
});

test('coverage reports hits and misses', () => {
  const db = fresh(), v = frontend(db);
  const cov = C.coverage(C.tailor(db, v), db);
  assert.ok(cov.hit.includes('react'));
  assert.ok(cov.pct > 50 && cov.pct <= 100);
});

test('renderer substitutes params, flags missing ones, escapes HTML', () => {
  const db = fresh(), v = backend(db);
  db.profile.name = 'A <script>';
  const out = C.renderResume(db, v, C.tailor(db, v));
  assert.ok(out.html.includes('A &lt;script&gt;'));
  assert.ok(out.html.includes('Acme Corp'));
  const fmt = C.makeFormatter({ role:'' }, null);
  assert.equal(fmt('As {{role}} **bold**'), 'As <span class="missing">{{role}}</span> <b>bold</b>');
  assert.match(out.pageCss, /size:letter/);
  assert.equal(C.pdfTitle(db, v), 'A <script> - Acme Corp Resume');
});

test('v1 import merges by id: same content is not duplicated, changed text becomes an override', () => {
  const db = fresh();
  const n = db.bullets.length;
  const doc = C.clone(C.EXAMPLE_V1);
  doc.sections[1].items[0].bullets[0].text = 'Tweaked in an old saved copy';
  doc.sections[1].items[0].bullets[1].enabled = false;
  const v = C.importV1(db, doc, { name:'Old copy' });
  assert.equal(db.bullets.length, n);
  assert.equal(v.overrides.b11, 'Tweaked in an old saved copy');
  assert.equal(v.state.b12, 'off');
});

test('legacy localStorage migration builds one database from current + library', () => {
  const cur = C.clone(C.EXAMPLE_V1); cur.meta.name = 'Master';
  const lib = { Master: C.clone(cur), 'Acme FE': C.clone(cur) };
  lib['Acme FE'].target.jobText = 'react';
  const db = C.migrateLegacy(cur, lib);
  assert.deepEqual([...db.variants.map(v => v.name)], ['Master', 'Acme FE']);
  assert.equal(db.variants[1].target.jobText, 'react');
  assert.equal(new Set(db.bullets.map(b => b.id)).size, db.bullets.length);
});

test('normalizeDB accepts a raw v1 document and drops orphans', () => {
  const db = C.normalizeDB(C.clone(C.EXAMPLE_V1));
  assert.equal(db.schema, 2);
  db.bullets.push({ id:'orphan', itemId:'nope', text:'x', tags:[] });
  assert.ok(!C.normalizeDB(db).bullets.some(b => b.id === 'orphan'));
});

test('deleting content cleans variant references', () => {
  const db = fresh(), v = frontend(db);
  C.setState(v, 'b11', 'pin'); v.overrides.b11 = 'x';
  C.deleteItem(db, 'exp1');
  assert.ok(!db.bullets.some(b => b.itemId === 'exp1'));
  assert.equal(v.state.b11, undefined);
  assert.equal(v.overrides.b11, undefined);
});

test('tag rename merges case-insensitively; delete removes', () => {
  const db = fresh();
  C.renameTag(db, 'Frontend', 'web');
  const idx = C.tagIndex(db);
  assert.ok(!idx.has('frontend'));
  assert.ok(idx.get('web').bullets.length > 0);
  C.deleteTag(db, 'web');
  assert.ok(!C.tagIndex(db).has('web'));
});

test('CSV round trip updates and creates records', () => {
  const db = fresh();
  const csv = C.toCSV(C.bulletRows(db), C.BULLET_COLS);
  const rows = C.parseCSV(csv);
  assert.equal(rows.length, db.bullets.length);
  rows[0].text = 'Has "quotes", commas\nand newline';
  rows.push({ id:'', itemId:'exp1', text:'Brand new', tags:'a, b' });
  const r = C.importBulletRows(db, C.parseCSV(C.toCSV(rows, C.BULLET_COLS)));
  assert.equal(r.created, 1);
  assert.equal(db.bullets[0].text, 'Has "quotes", commas\nand newline');
  assert.deepEqual([...db.bullets.at(-1).tags], ['a', 'b']);
});

test('application status history and stats', () => {
  const db = fresh();
  const a = C.newApplication({ company:'Acme' }); db.applications.push(a);
  C.setStatus(a, 'Applied'); C.setStatus(a, 'Interview'); C.setStatus(a, 'Rejected');
  const b = C.newApplication({ company:'B' }); db.applications.push(b); C.setStatus(b, 'Applied');
  b.nextDate = '2000-01-01';
  const s = C.appStats(db);
  assert.equal(s.sent, 2);
  assert.equal(s.interviews, 1);   // rejected after interview still counts
  assert.equal(s.responseRate, 0.5);
  assert.equal(s.due, 1);
  assert.ok(a.dateApplied);
});

test('usage counts variants that include each record', () => {
  const db = fresh();
  const u = C.usage(db);
  assert.equal(u.get('exp1'), 2);
  C.setState(frontend(db), 'exp1', 'off');
  assert.equal(C.usage(db).get('exp1'), 1);
});

test('profile links only produce http(s)/mailto hrefs', () => {
  const db = fresh(), v = backend(db);
  db.profile.links = 'evil | javascript:alert(1)\nsite.com';
  const html = C.renderResume(db, v, C.tailor(db, v)).html;
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('href="https://site.com"'));
});
