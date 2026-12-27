'use strict';
/* =====================================================================
   Data model: one normalized database is the single source of truth.

   db = {
     schema, meta:{ currentVariant },
     profile, params[]            master defaults ({{key}} placeholders)
     sections[]  { id, title, type, placement }
     items[]     { id, sectionId, heading.. | text | label, skills, tags[], archived }
     bullets[]   { id, itemId, text, tags[] }
     variants[]  { id, name, params[], target, theme,
                   sections:{ [sectionId]: { enabled, maxItems, maxBullets, sort } },
                   order:[sectionId],                              variant-specific section order; empty = shared order
                   state:{ [itemOrBulletId]: 'pin' | 'off' },     absent = auto
                   overrides:{ [itemOrBulletId]: text } }          variant-specific wording
     snapshots[] { id, variantId, variantName, created, label, html, pageClass, pageVars, pageCss, text }
     applications[] { id, company, role, status, history[], variantId, snapshotId, jobText, ... }
   }
   Variants reference content by id, never copy it. Snapshots freeze what was sent.
   ===================================================================== */
const SCHEMA = 2;
const SECTION_TYPES = {
  entries:{ label:'Entries (jobs, projects, education)', bullets:true },
  text:   { label:'Text variants (summary / objective)' },
  skills: { label:'Skill groups' },
  list:   { label:'Simple list (certs, awards)' }
};
const STATUSES = ['Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Accepted', 'Rejected', 'Withdrawn', 'Ghosted'];
const ACTIVE = new Set(['Applied', 'Screening', 'Interview', 'Offer']);
const RESPONDED = new Set(['Screening', 'Interview', 'Offer', 'Accepted']);
const INTERVIEWED = new Set(['Interview', 'Offer', 'Accepted']);
const DEFAULT_THEME = { layout:'classic', font:'sans', size:10.5, accent:'#1f4e79', density:'normal', paper:'letter', margin:0.6, guides:true, zoom:100 };
const DEFAULT_TARGET = { jobText:'', keywords:'', url:'', autoTailor:true, highlight:true };
const DEFAULT_SECCFG = { enabled:true, maxItems:0, maxBullets:0, sort:'original' };
const ITEM_FIELDS = ['heading', 'subheading', 'location', 'start', 'end', 'text', 'label', 'skills'];
const APP_FIELDS = ['company', 'role', 'url', 'location', 'source', 'status', 'dateApplied', 'salary', 'contact', 'nextAction', 'nextDate', 'notes', 'jobText'];

/* ---------- constructors ---------- */
function newDB(){
  return { schema:SCHEMA, meta:{ created:nowISO(), updated:nowISO(), currentVariant:null },
    profile:{ name:'', title:'{{role}}', email:'', phone:'', location:'', links:'' },
    params:[{ key:'company', value:'' }, { key:'role', value:'' }],
    sections:[], items:[], bullets:[], variants:[], snapshots:[], applications:[] };
}
function newVariant(name){
  return { id:uid(), name:name || 'New variant', created:nowISO(), updated:nowISO(), notes:'',
    params:[], target:clone(DEFAULT_TARGET), theme:clone(DEFAULT_THEME), sections:{}, order:[], state:{}, overrides:{} };
}
function newSection(type, title){ return { id:uid(), title:title || 'New section', type, placement: type === 'skills' || type === 'list' ? 'side' : 'main' }; }
function newItem(sectionId, type){
  const base = { id:uid(), sectionId, tags:[], archived:false };
  if (type === 'entries') return Object.assign(base, { heading:'New entry', subheading:'', location:'', start:'', end:'' });
  if (type === 'skills') return Object.assign(base, { label:'Group', skills:'' });
  return Object.assign(base, { text:'' });
}
function newBullet(itemId, text = ''){ return { id:uid(), itemId, text, tags:[] }; }
function newApplication(data){
  const a = { id:uid(), created:nowISO(), updated:nowISO(), history:[], variantId:null, snapshotId:null };
  for (const f of APP_FIELDS) a[f] = '';
  a.status = 'Saved';
  return Object.assign(a, data || {});
}

/* ---------- normalisation ---------- */
function isV1(d){ return d && d.schema !== SCHEMA && Array.isArray(d.sections) && d.sections.some(s => Array.isArray(s.items)) && !Array.isArray(d.items); }
function normalizeDB(d){
  if (isV1(d)){ const db = newDB(); importV1(db, d, { select:true }); d = db; }
  d = d && typeof d === 'object' ? d : newDB();
  const base = newDB();
  for (const k of Object.keys(base)) if (d[k] == null) d[k] = base[k];
  d.schema = SCHEMA;
  d.meta = Object.assign(base.meta, d.meta);
  d.profile = Object.assign(base.profile, d.profile);
  if (!Array.isArray(d.params)) d.params = Object.entries(d.params || {}).map(([key, value]) => ({ key, value }));
  for (const s of d.sections){ s.id ||= uid(); if (!SECTION_TYPES[s.type]) s.type = 'entries'; s.title ??= ''; s.placement ||= 'main'; }
  const secIds = new Set(d.sections.map(s => s.id));
  d.items = d.items.filter(i => secIds.has(i.sectionId));
  for (const i of d.items){ i.id ||= uid(); i.tags = splitList(i.tags); i.archived = !!i.archived; }
  const itemIds = new Set(d.items.map(i => i.id));
  d.bullets = d.bullets.filter(b => itemIds.has(b.itemId));
  for (const b of d.bullets){ b.id ||= uid(); b.tags = splitList(b.tags); b.text ??= ''; }
  for (const v of d.variants){
    const nv = newVariant(v.name);
    for (const k of Object.keys(nv)) if (v[k] == null) v[k] = nv[k];
    v.target = Object.assign(clone(DEFAULT_TARGET), v.target);
    v.theme = Object.assign(clone(DEFAULT_THEME), v.theme);
    v.order = Array.isArray(v.order) ? [...new Set(v.order)].filter(id => secIds.has(id)) : [];
    if (!Array.isArray(v.params)) v.params = Object.entries(v.params || {}).map(([key, value]) => ({ key, value }));
  }
  if (!d.variants.length) d.variants.push(newVariant('Master'));
  if (!d.variants.some(v => v.id === d.meta.currentVariant)) d.meta.currentVariant = d.variants[0].id;
  for (const a of d.applications){ const n = newApplication(); for (const k of Object.keys(n)) if (a[k] == null) a[k] = n[k]; }
  return d;
}

/* ---------- import of schema-1 templates (single resume documents) ---------- */
function importV1(db, doc, opts = {}){
  doc = doc || {};
  const v = newVariant(opts.name || doc.meta?.name || 'Imported');
  if (!db.profile.name && doc.profile){
    for (const k of Object.keys(db.profile)) if (doc.profile[k] != null) db.profile[k] = doc.profile[k];
  }
  const params = Array.isArray(doc.params) ? doc.params : Object.entries(doc.params || {}).map(([key, value]) => ({ key, value }));
  for (const p of params){
    if (!p.key) continue;
    let m = db.params.find(x => x.key === p.key);
    if (!m){ m = { key:p.key, value: p.key === 'company' || p.key === 'role' ? '' : (p.value ?? '') }; db.params.push(m); }
    if ((p.value ?? '') !== m.value) v.params.push({ key:p.key, value:p.value ?? '' });
  }
  if (doc.target) Object.assign(v.target, doc.target);
  if (doc.theme) Object.assign(v.theme, doc.theme);
  const order = [];
  const markState = (src, id) => { if (src.enabled === false) v.state[id] = 'off'; else if (src.pinned) v.state[id] = 'pin'; };
  for (const s of doc.sections || []){
    const type = SECTION_TYPES[s.type] ? s.type : 'entries';
    let sec = db.sections.find(x => x.id && x.id === s.id);
    if (!sec){ sec = { id:s.id || uid(), title:s.title || '', type, placement:s.placement || newSection(type).placement }; db.sections.push(sec); }
    order.push(sec.id);
    v.sections[sec.id] = { enabled:s.enabled !== false, maxItems:+s.maxItems || 0, maxBullets:+s.maxBullets || 0, sort:s.sort || 'original' };
    for (const it of s.items || []){
      let ex = it.id && db.items.find(x => x.id === it.id);
      if (!ex){
        ex = { id:it.id || uid(), sectionId:sec.id, tags:splitList(it.tags), archived:false };
        for (const f of ITEM_FIELDS) if (it[f] != null) ex[f] = it[f];
        db.items.push(ex);
      } else if (it.text != null && it.text !== ex.text) v.overrides[ex.id] = it.text;
      markState(it, ex.id);
      for (const b0 of it.bullets || []){
        const b = typeof b0 === 'string' ? { text:b0 } : b0;
        let eb = b.id && db.bullets.find(x => x.id === b.id);
        if (!eb){ eb = { id:b.id || uid(), itemId:ex.id, text:b.text || '', tags:splitList(b.tags) }; db.bullets.push(eb); }
        else if ((b.text || '') !== eb.text) v.overrides[eb.id] = b.text || '';
        markState(b, eb.id);
      }
    }
  }
  setOrder(db, v, order);
  db.variants.push(v);
  if (opts.select || !db.meta.currentVariant) db.meta.currentVariant = v.id;
  return v;
}
/** Builds a database from the v1 app's localStorage ('rb.current' + 'rb.library'). */
function migrateLegacy(current, library){
  const db = newDB();
  if (current) importV1(db, current, { name:current.meta?.name || 'Master', select:true });
  const entries = Object.entries(library || {}).sort((a, b) => String(a[1].meta?.saved || '').localeCompare(String(b[1].meta?.saved || '')));
  for (const [name, doc] of entries) if (!current || name !== current.meta?.name) importV1(db, doc, { name });
  return normalizeDB(db);
}

/* ---------- lookups ---------- */
const sectionById = (db, id) => db.sections.find(s => s.id === id);
const itemById = (db, id) => db.items.find(i => i.id === id);
const itemsOf = (db, sid) => db.items.filter(i => i.sectionId === sid);
const bulletsOf = (db, iid) => db.bullets.filter(b => b.itemId === iid);
const curVariant = db => db.variants.find(v => v.id === db.meta.currentVariant) || db.variants[0];
const stateOf = (v, id) => v.state[id] || 'auto';
function setState(v, id, s){ if (s === 'auto' || !s) delete v.state[id]; else v.state[id] = s; }
function secCfg(v, sid){
  const c = v.sections[sid] || (v.sections[sid] = {});
  for (const [k, d] of Object.entries(DEFAULT_SECCFG)) if (c[k] == null) c[k] = d;
  return c;
}
/** Sections in the order this variant shows them. Sections its own order does not list yet follow their shared-order neighbour. */
function orderedSections(db, v){
  if (!v.order.length) return db.sections;
  const out = v.order.map(id => sectionById(db, id)).filter(Boolean);
  db.sections.forEach((s, i) => { if (!out.includes(s)) out.splice(i ? out.indexOf(db.sections[i - 1]) + 1 : 0, 0, s); });
  return out;
}
/** Gives the variant its own section order; an order equal to the shared one is not stored. */
function setOrder(db, v, ids){
  v.order = [...new Set(ids)];
  const own = orderedSections(db, v);
  v.order = own.every((s, i) => s === db.sections[i]) ? [] : own.map(s => s.id);
}
function resolveParams(db, v){
  const m = {};
  for (const p of db.params) if (p.key) m[p.key.trim()] = p.value ?? '';
  for (const p of v.params) if (p.key && (p.value ?? '') !== '') m[p.key.trim()] = p.value;
  return m;
}
function varParam(db, v, key){
  let p = v.params.find(x => x.key === key);
  if (!p){ p = { key, value:'' }; v.params.push(p); }
  if (!db.params.some(x => x.key === key)) db.params.push({ key, value:'' });
  return p;
}
function itemLabel(it){ return it.heading || it.label || it.text || '(empty)'; }

/* ---------- mutations ---------- */
/** Swap rec with its nearest neighbour (same group) in direction dir. Arrays keep display order. */
function moveRecord(arr, rec, dir, sameGroup = () => true){
  const i = arr.indexOf(rec); let j = i + dir;
  while (j >= 0 && j < arr.length && !sameGroup(arr[j])) j += dir;
  if (i < 0 || j < 0 || j >= arr.length) return false;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  return true;
}
function moveSection(db, v, sec, dir){
  const list = [...orderedSections(db, v)];
  if (!moveRecord(list, sec, dir)) return false;
  setOrder(db, v, list.map(s => s.id));
  return true;
}
/** Makes this variant's order the shared one. Variants with their own order keep it. */
function shareOrder(db, v){
  const own = db.variants.filter(x => x !== v && x.order.length).map(x => [x, orderedSections(db, x).map(s => s.id)]);
  db.sections = [...orderedSections(db, v)];
  v.order = [];
  for (const [x, ids] of own) setOrder(db, x, ids);
}
function forgetId(db, id){ for (const v of db.variants){ v.order = v.order.filter(x => x !== id); delete v.state[id]; delete v.overrides[id]; delete v.sections[id]; } }
function deleteBullet(db, id){ db.bullets = db.bullets.filter(b => b.id !== id); forgetId(db, id); }
function deleteItem(db, id){
  for (const b of bulletsOf(db, id)) deleteBullet(db, b.id);
  db.items = db.items.filter(i => i.id !== id); forgetId(db, id);
}
function deleteSection(db, id){
  for (const i of itemsOf(db, id)) deleteItem(db, i.id);
  db.sections = db.sections.filter(s => s.id !== id); forgetId(db, id);
}
function insertAfter(arr, ref, rec){ const i = arr.indexOf(ref); arr.splice(i < 0 ? arr.length : i + 1, 0, rec); }
function duplicateBullet(db, b){ const c = Object.assign(clone(b), { id:uid() }); insertAfter(db.bullets, b, c); return c; }
function duplicateItem(db, it, sectionId){
  const c = Object.assign(clone(it), { id:uid(), sectionId:sectionId || it.sectionId });
  insertAfter(db.items, it, c);
  for (const b of bulletsOf(db, it.id)) db.bullets.push(Object.assign(clone(b), { id:uid(), itemId:c.id }));
  return c;
}
function duplicateSection(db, s){
  const c = Object.assign(clone(s), { id:uid(), title:s.title + ' (copy)' });
  insertAfter(db.sections, s, c);
  for (const it of itemsOf(db, s.id)) duplicateItem(db, it, c.id);
  return c;
}
function duplicateVariant(db, v, name){
  const c = Object.assign(clone(v), { id:uid(), name:name || v.name + ' (copy)', created:nowISO(), updated:nowISO() });
  insertAfter(db.variants, v, c);
  return c;
}
function deleteVariant(db, id){
  db.variants = db.variants.filter(v => v.id !== id);
  if (!db.variants.length) db.variants.push(newVariant('Master'));
  if (db.meta.currentVariant === id) db.meta.currentVariant = db.variants[0].id;
  for (const a of db.applications) if (a.variantId === id) a.variantId = null;
}

/* ---------- tags ---------- */
function tagIndex(db){
  const m = new Map();
  const add = (t, kind, rec) => {
    const k = t.toLowerCase();
    if (!m.has(k)) m.set(k, { tag:t, items:[], bullets:[] });
    m.get(k)[kind].push(rec);
  };
  for (const i of db.items) i.tags.forEach(t => add(t, 'items', i));
  for (const b of db.bullets) b.tags.forEach(t => add(t, 'bullets', b));
  return m;
}
function renameTag(db, from, to){
  const f = from.toLowerCase(), t = to.trim();
  for (const r of [...db.items, ...db.bullets]){
    if (!r.tags.some(x => x.toLowerCase() === f)) continue;
    const out = [];
    for (const x of r.tags.map(x => x.toLowerCase() === f ? t : x)) if (x && !out.some(y => y.toLowerCase() === x.toLowerCase())) out.push(x);
    r.tags = out;
  }
}
const deleteTag = (db, tag) => renameTag(db, tag, '');

/* ---------- applications ---------- */
function setStatus(app, status){
  if (app.status === status) return;
  app.status = status; app.updated = nowISO();
  app.history.push({ date:today(), status });
  if (status === 'Applied' && !app.dateApplied) app.dateApplied = today();
}
const reached = (a, set) => set.has(a.status) || a.history.some(x => set.has(x.status));
function appStats(db, t = today()){
  const apps = db.applications, sent = apps.filter(a => a.status !== 'Saved' || a.dateApplied);
  const byStatus = Object.fromEntries(STATUSES.map(s => [s, 0]));
  apps.forEach(a => byStatus[a.status] = (byStatus[a.status] || 0) + 1);
  const responded = sent.filter(a => reached(a, RESPONDED)).length;
  return {
    total:apps.length, sent:sent.length, byStatus,
    active:apps.filter(a => ACTIVE.has(a.status)).length,
    responded, responseRate: sent.length ? responded / sent.length : 0,
    interviews:sent.filter(a => reached(a, INTERVIEWED)).length,
    offers:apps.filter(a => reached(a, new Set(['Offer', 'Accepted']))).length,
    due:apps.filter(a => a.nextDate && a.nextDate <= t && !['Accepted', 'Rejected', 'Withdrawn'].includes(a.status)).length
  };
}

/* ---------- CSV interchange ---------- */
const BULLET_COLS = ['id', 'itemId', 'section', 'item', 'text', 'tags'];
const ITEM_COLS = ['id', 'sectionId', 'section', 'heading', 'subheading', 'location', 'start', 'end', 'label', 'skills', 'text', 'tags', 'archived'];
const APP_COLS = ['id', 'company', 'role', 'status', 'dateApplied', 'location', 'source', 'url', 'salary', 'contact', 'nextAction', 'nextDate', 'variant', 'notes'];
function bulletRows(db){
  return db.bullets.map(b => { const it = itemById(db, b.itemId), s = it && sectionById(db, it.sectionId);
    return { id:b.id, itemId:b.itemId, section:s?.title, item:it && itemLabel(it), text:b.text, tags:b.tags }; });
}
function itemRows(db){ return db.items.map(i => Object.assign({}, i, { section:sectionById(db, i.sectionId)?.title, archived:i.archived ? 'yes' : '' })); }
function appRows(db){ return db.applications.map(a => Object.assign({}, a, { variant:db.variants.find(v => v.id === a.variantId)?.name || '' })); }
/** Rows with a known id update that record; rows without id (but a valid parent id) create one. */
function importBulletRows(db, rows){
  const r = { updated:0, created:0, skipped:0 };
  for (const row of rows){
    const b = row.id && db.bullets.find(x => x.id === row.id);
    if (b){ if (row.text != null) b.text = row.text; if (row.tags != null) b.tags = splitList(row.tags); r.updated++; }
    else if (itemById(db, row.itemId)){ const n = newBullet(row.itemId, row.text || ''); if (row.id) n.id = row.id; n.tags = splitList(row.tags); db.bullets.push(n); r.created++; }
    else r.skipped++;
  }
  return r;
}
function importItemRows(db, rows){
  const r = { updated:0, created:0, skipped:0 };
  for (const row of rows){
    let it = row.id && itemById(db, row.id);
    if (!it){
      const s = sectionById(db, row.sectionId);
      if (!s){ r.skipped++; continue; }
      it = newItem(s.id, s.type); if (row.id) it.id = row.id; db.items.push(it); r.created++;
    } else r.updated++;
    for (const f of ITEM_FIELDS) if (row[f] != null && (row[f] !== '' || it[f] != null)) it[f] = row[f];
    if (row.tags != null) it.tags = splitList(row.tags);
    if (row.archived != null) it.archived = /^(yes|true|1|x)$/i.test(row.archived.trim());
  }
  return r;
}
