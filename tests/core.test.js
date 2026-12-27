'use strict';
// Unit tests for the DOM-free core (model, engine, renderer). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILES = ['util.js', 'terms.js', 'model.js', 'engine.js', 'render.js', 'example.js'];
const EXPORTS = 'clone uid splitList toCSV parseCSV newDB newVariant newSection newItem newBullet newApplication normalizeDB importV1 migrateLegacy ' +
  'curVariant stateOf setState secCfg resolveParams itemsOf bulletsOf moveRecord deleteItem deleteSection duplicateItem duplicateVariant deleteVariant ' +
  'tagIndex renameTag deleteTag setStatus appStats bulletRows itemRows importBulletRows importItemRows BULLET_COLS ITEM_COLS ' +
  'analyze tailor coverage usage viewText renderResume orderedSections moveSection shareOrder duplicateSection makeFormatter pdfTitle exampleDB EXAMPLE_V1 EXAMPLE_JD_FRONTEND ' +
  'termKey hasTerm jdTerms';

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

const orderOf = (db, v) => C.orderedSections(db, v).map(s => s.id).join();
test('moving a section changes that variant only, in both layouts', () => {
  const db = fresh(), f = frontend(db), b = backend(db), shared = orderOf(db, b);
  const edu = db.sections.find(s => s.id === 'edu');
  while (C.moveSection(db, f, edu, -1));
  assert.equal(orderOf(db, f).split(',')[0], 'edu');
  assert.equal(orderOf(db, b), shared);
  for (const layout of ['classic', 'modern']){
    f.theme.layout = b.theme.layout = layout;
    const html = v => C.renderResume(db, v, C.tailor(db, v)).html;
    assert.ok(html(f).indexOf('>Education<') < html(f).indexOf('>Skills<'));
    assert.ok(html(b).indexOf('>Education<') > html(b).indexOf('>Skills<'));
  }
  while (C.moveSection(db, f, edu, 1));
  C.moveSection(db, f, edu, -1);
  assert.equal(orderOf(db, f), shared);
  assert.equal(f.order.length, 0, 'back at the shared order nothing is stored');
});
test('own section order survives added, duplicated and deleted sections and a reload', () => {
  const db = fresh(), f = frontend(db);
  C.moveSection(db, f, db.sections.find(s => s.id === 'edu'), -1);
  const copy = C.duplicateSection(db, db.sections.find(s => s.id === 'exp'));
  const added = C.newSection('list', 'Awards'); db.sections.push(added);
  C.deleteSection(db, 'proj');
  const want = ['summary', 'exp', copy.id, 'edu', 'skills', 'certs', added.id].join();
  assert.equal(orderOf(db, f), want);
  f.order.push('gone', 'edu');
  const back = C.normalizeDB(C.clone(db));
  assert.equal(orderOf(back, frontend(back)), want);
  const old = C.clone(db); old.variants.forEach(v => delete v.order);
  C.normalizeDB(old);
  assert.equal(orderOf(old, frontend(old)), old.sections.map(s => s.id).join(), 'databases without the field use the shared order');
});
test('sharing an order reaches variants without one and leaves custom ones alone', () => {
  const db = fresh(), f = frontend(db), b = backend(db);
  const third = C.duplicateVariant(db, b, 'Third');
  C.moveSection(db, f, db.sections.find(s => s.id === 'edu'), -1);
  C.moveSection(db, third, db.sections.find(s => s.id === 'certs'), -1);
  const mine = orderOf(db, f), custom = orderOf(db, third);
  C.shareOrder(db, f);
  assert.equal(orderOf(db, f), mine);
  assert.equal(orderOf(db, b), mine);
  assert.equal(orderOf(db, third), custom);
});
test('v1 import keeps each saved resume\'s section order', () => {
  const a = C.clone(C.EXAMPLE_V1), b = C.clone(C.EXAMPLE_V1);
  b.sections.reverse(); b.meta.name = 'Reversed';
  const db = C.migrateLegacy(a, { Reversed:b });
  assert.equal(orderOf(db, db.variants[0]), a.sections.map(s => s.id).join());
  assert.equal(orderOf(db, db.variants[1]), b.sections.map(s => s.id).join());
  assert.equal(db.variants[0].order.length, 0);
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

const coverFor = (jobText, edit = () => {}) => {
  const db = fresh(), v = backend(db);
  v.target.jobText = jobText; v.target.keywords = '';
  edit(db, v);
  const view = C.tailor(db, v);
  return { db, v, view, cov:C.coverage(view, db) };
};

test('equivalent wordings share a key; related but different skills do not', () => {
  const same = [['k8s', 'Kubernetes'], ['Postgres', 'PostgreSQL'], ['AWS', 'Amazon Web Services'], ['CI/CD', 'continuous integration'],
    ['front-end', 'frontend'], ['REST APIs', 'RESTful API'], ['KPIs', 'key performance indicators'], ['cross functional', 'cross-functional']];
  for (const [a, b] of same) assert.equal(C.termKey(a), C.termKey(b), a + ' = ' + b);
  const different = [['java', 'javascript'], ['sql', 'postgresql'], ['c++', 'c#'], ['react', 'react native'], ['aws', 'azure']];
  for (const [a, b] of different) assert.notEqual(C.termKey(a), C.termKey(b), a + ' != ' + b);
  assert.ok(!C.hasTerm('Java', 'javascript'));
  assert.ok(!C.hasTerm('Node.js', 'javascript'));
});

test('a listing saying k8s matches a resume saying Kubernetes, and the other way round', () => {
  const a = coverFor('We run k8s on Amazon Web Services with Postgres.');
  for (const k of ['k8s', 'amazon web services', 'postgres']) assert.ok(a.cov.hit.includes(k), k);
  assert.equal(a.cov.via.get('k8s'), 'Kubernetes');
  assert.ok(a.view.scores.get('b12') > 0);
  const b = coverFor('Kubernetes required.', db => {
    for (const r of [...db.items, ...db.bullets]){
      r.tags = r.tags.filter(t => t !== 'kubernetes');
      for (const f of ['text', 'skills', 'heading']) if (r[f]) r[f] = r[f].replace(/Kubernetes/gi, 'k8s');
    }
  });
  assert.ok(b.cov.hit.includes('kubernetes'));
  assert.equal(b.cov.via.get('kubernetes'), 'k8s');
});

test('one meaning is listed and counted once', () => {
  const { cov } = coverFor('Kubernetes (k8s). K8s experience. Kubernetes.', (db, v) => { v.target.keywords = 'k8s'; });
  assert.equal([...cov.hit, ...cov.miss].filter(k => C.termKey(k) === C.termKey('k8s')).length, 1);
});

test('missing terms leave out filler and keep real skills', () => {
  const { cov } = coverFor('You\u2019ll build and maintain reliable systems, collaborate with partners, and go above and beyond. 5+ years building services. '
    + 'Build tools with Snowflake and Airflow. Project management and HubSpot a plus.');
  const all = [...cov.hit, ...cov.miss];
  for (const k of ['build', 'building', 'systems', 'reliable', 'maintain', 'services', 'collaborate', 'partners', 'tools', '5+', 'beyond', 'go'])
    assert.ok(!all.includes(k), k);
  for (const k of ['snowflake', 'airflow', 'project management', 'hubspot']) assert.ok(cov.miss.includes(k), k);
});

test('a filler word still counts when it is your own tag or extra keyword', () => {
  const { cov } = coverFor('Design and build systems.', (db, v) => { v.target.keywords = 'systems'; db.bullets[0].tags.push('design'); });
  assert.ok([...cov.hit, ...cov.miss].includes('systems'));
  assert.ok(cov.hit.includes('design'));
});

test('skills that are ordinary words need the skill spelling or a list', () => {
  assert.ok(C.hasTerm('Services in Go and Rust', 'golang'));
  assert.ok(C.hasTerm('python, go, java', 'golang'));
  assert.ok(!C.hasTerm('ready to go the extra mile', 'golang'));
  assert.ok(!C.hasTerm('Go-to-market strategy', 'golang'));
  assert.ok(!C.hasTerm('and the rest of the team', 'rest api'));
});

test('highlighting marks equivalent wordings only as whole terms', () => {
  const { db, v, view } = coverFor('k8s and Golang', (d, x) => { x.target.highlight = true; });
  const html = C.renderResume(db, v, view).html;
  assert.ok(html.includes('<mark>Kubernetes</mark>'));
  assert.ok(html.includes('<mark>Go</mark>'));
});

const TECH_JD = `Electro-Mechanical Technician
Company: Initech Devices (Precision Rigs, Inc. / PRX)
Location: 1 Main St, Boulder, CO
Pay Range: $21.90 - $28.77/hr

About the Job
PRX builds vacuum systems in Boulder, CO.
* Assemble wiring harnesses from wiring diagrams, BOMs and assembly prints.
* Soldering, crimping, cable assembly and root-cause analysis. Troubleshoot wiring diagrams.
* Pneumatic systems; ERP/MRP experience.

Compensation and Benefits
* $21.90 - $28.77/hr in Boulder, CO.
* Dental, 401(k), ESPP, PTO, pet insurance.

Preferred Qualifications
* Optics.`;

test('hands-on technical listing: skills in, employer, place, pay and benefits out', () => {
  const terms = C.jdTerms(TECH_JD).map(x => x.term);
  for (const k of ['wiring harnesses', 'wiring diagrams', 'boms', 'assembly prints', 'soldering', 'crimping', 'cable assembly', 'root-cause analysis',
    'troubleshoot', 'pneumatic', 'erp', 'mrp', 'optics', 'vacuum systems']) assert.ok(terms.includes(k), k);
  for (const k of ['initech', 'prx', 'boulder', 'co', 'hr', 'espp', 'pto', 'pet', 'diagrams', 'harnesses', 'root'])
    assert.ok(!terms.includes(k), k);
});

test('trade wordings match across forms', () => {
  const resume = 'Electromechanical assembler: soldered wire harnesses, read blueprints and bills of materials, preventative maintenance.';
  for (const k of ['electro-mechanical', 'soldering', 'wiring harness', 'engineering drawings', 'BOMs', 'preventive maintenance'])
    assert.ok(C.hasTerm(resume, k), k);
  assert.ok(!C.hasTerm('$28/hr', 'human resources'));
});

test('a listing pasted as one long line is still read', () => {
  assert.ok(C.jdTerms('Company: Initech. ' + 'We need someone for the job. '.repeat(8) + 'Snowflake required.').some(x => x.term === 'snowflake'));
});
