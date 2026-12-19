'use strict';
/* =====================================================================
   Data view: spreadsheet-style tables over the master content.
   Bullets / Items / Tags with filters, sorting, bulk actions, CSV.
   ===================================================================== */
const DATA_TABS = { bullets:'Bullets', items:'Items', tags:'Tags' };
const DF = { q:'', section:'', flag:'', sort:'', dir:1, sel:new Set() };   // filter state survives re-renders

function renderData(){
  const root = $('#view-data');
  const view = tailor(DB, V()), use = usage(DB);
  const tabs = h('nav', { class:'tabs inline' }, Object.entries(DATA_TABS).map(([k, t]) =>
    h('button', { class:k === UI.dataTab ? 'active' : '', onclick:() => { UI.dataTab = k; lsSet('rb2.dataTab', k); DF.sel.clear(); DF.sort = ''; renderData(); } }, t)));
  const ctx = { view, use, n:DB.variants.length };
  const body = UI.dataTab === 'tags' ? tagsTable(ctx) : UI.dataTab === 'items' ? itemsTable(ctx) : bulletsTable(ctx);
  root.replaceChildren(h('div', { class:'data-head' }, tabs, h('span', { class:'grow' }),
    h('span', { class:'hint' }, 'Scores and states refer to variant ', h('b', {}, V().name), '. "Used" = variants whose output includes it.')), body);
}

/* ---------- shared table pieces ---------- */
function filterBar(extra = []){
  const q = h('input', { type:'search', placeholder:'Filter text or tags\u2026', value:DF.q, class:'q' });
  q.addEventListener('input', () => { DF.q = q.value; renderDataKeepFocus('.q'); });
  const secSel = h('select', {}, h('option', { value:'' }, 'All sections'), DB.sections.map(s => h('option', { value:s.id }, s.title || '(untitled)')));
  secSel.value = DF.section; secSel.onchange = () => { DF.section = secSel.value; renderData(); };
  return h('div', { class:'row wrap filters' }, q, secSel, ...extra);
}
function flagSelect(options){
  const s = h('select', {}, Object.entries(options).map(([k, t]) => h('option', { value:k }, t)));
  s.value = DF.flag; s.onchange = () => { DF.flag = s.value; renderData(); };
  return s;
}
function renderDataKeepFocus(sel){
  const pos = $(sel)?.selectionStart; renderData();
  const el = $(sel); if (el){ el.focus(); if (pos != null) el.setSelectionRange(pos, pos); }
}
const matchQ = (...parts) => !DF.q || parts.join(' ').toLowerCase().includes(DF.q.toLowerCase());
function sortRows(rows, getters){
  if (!DF.sort || !getters[DF.sort]) return rows;
  const g = getters[DF.sort];
  return rows.slice().sort((a, b) => { const x = g(a), y = g(b); return (x > y ? 1 : x < y ? -1 : 0) * DF.dir; });
}
function thCell(label, key){
  if (!key) return h('th', {}, label);
  const on = DF.sort === key;
  return h('th', { class:'sortable' + (on ? ' on' : ''), onclick:() => { DF.dir = on ? -DF.dir : 1; DF.sort = key; renderData(); } },
    label + (on ? (DF.dir > 0 ? ' \u25b4' : ' \u25be') : ''));
}
const cellInput = (obj, key, cls = '') => {
  const i = h('input', { type:'text', value:obj[key] ?? '', class:cls });
  i.addEventListener('input', () => { obj[key] = i.value; changed({ preview:false }); });
  return i;
};
const cellTags = obj => {
  const i = h('input', { type:'text', value:obj.tags.join(', '), class:'tags-in', placeholder:'untagged' });
  i.addEventListener('input', () => { obj.tags = splitList(i.value); changed({ preview:false }); });
  return i;
};
const cellArea = (obj, key) => {
  const t = h('textarea', { rows:Math.min(4, Math.max(1, Math.ceil(String(obj[key] || '').length / 70))) });
  t.value = obj[key] || '';
  t.addEventListener('input', () => { obj[key] = t.value; changed({ preview:false }); });
  return t;
};
function stateCell(id){
  const v = V(), s = h('select', { class:'st-sel st-' + stateOf(v, id) }, ['auto', 'pin', 'off'].map(x => h('option', { value:x }, x)));
  s.value = stateOf(v, id);
  s.onchange = () => { setState(v, id, s.value); s.className = 'st-sel st-' + s.value; changed({ preview:false }); };
  return s;
}
function selectCell(id){
  const c = h('input', { type:'checkbox', checked:DF.sel.has(id) });
  c.onchange = () => { c.checked ? DF.sel.add(id) : DF.sel.delete(id); $('#bulk-n') && ($('#bulk-n').textContent = DF.sel.size + ' selected'); };
  return c;
}
function selectAllCell(ids){
  const c = h('input', { type:'checkbox', title:'Select all shown', checked:ids.length > 0 && ids.every(id => DF.sel.has(id)) });
  c.onchange = () => { ids.forEach(id => c.checked ? DF.sel.add(id) : DF.sel.delete(id)); renderData(); };
  return c;
}
function bulkBar(kind){
  const recs = () => (kind === 'bullets' ? DB.bullets : DB.items).filter(r => DF.sel.has(r.id));
  const act = fn => () => { const rs = recs(); if (!rs.length) return toast('Select rows first.'); fn(rs); changed({ preview:false }); renderData(); };
  return h('div', { class:'row wrap bulk' },
    h('span', { id:'bulk-n', class:'hint' }, DF.sel.size + ' selected'),
    h('button', { onclick:act(async rs => { const t = await promptText('Add tags to ' + rs.length + ' rows', '', 'Tags (comma separated)'); if (!t) return;
      for (const r of rs) for (const x of splitList(t)) if (!r.tags.some(y => y.toLowerCase() === x.toLowerCase())) r.tags.push(x);
      changed({ preview:false }); renderData(); }) }, 'Add tags'),
    h('button', { onclick:act(async rs => { const t = await promptText('Remove tags from ' + rs.length + ' rows', '', 'Tags (comma separated)'); if (!t) return;
      const kill = splitList(t).map(x => x.toLowerCase()); for (const r of rs) r.tags = r.tags.filter(x => !kill.includes(x.toLowerCase()));
      changed({ preview:false }); renderData(); }) }, 'Remove tags'),
    ['auto', 'pin', 'off'].map(s => h('button', { onclick:act(rs => rs.forEach(r => setState(V(), r.id, s))) }, 'Set ' + s)),
    kind === 'items' && h('button', { onclick:act(rs => { const on = !rs.every(r => r.archived); rs.forEach(r => r.archived = on); }) }, 'Toggle archived'),
    h('button', { class:'danger', onclick:act(rs => {
      if (!confirm(`Delete ${rs.length} ${kind} from the master content (all variants)?`)) return;
      rs.forEach(r => kind === 'bullets' ? deleteBullet(DB, r.id) : deleteItem(DB, r.id)); DF.sel.clear();
    }) }, 'Delete'),
    h('span', { class:'grow' }),
    h('button', { onclick:() => download(kind + '.csv', kind === 'bullets' ? toCSV(bulletRows(DB), BULLET_COLS) : toCSV(itemRows(DB), ITEM_COLS), 'text/csv') }, 'Export CSV'),
    h('button', { onclick:() => importCSV(kind) }, 'Import CSV'));
}
async function importCSV(kind){
  const f = await pickFile('.csv,text/csv'); if (!f) return;
  try {
    const rows = parseCSV(await f.text());
    const r = kind === 'bullets' ? importBulletRows(DB, rows) : importItemRows(DB, rows);
    changed({ structural:true });
    toast(`CSV: ${r.updated} updated, ${r.created} created, ${r.skipped} skipped`, 4000);
  } catch (e){ toast('CSV import failed: ' + e.message, 5000); }
}
const usedCell = (ctx, id) => h('td', { class:'num' + ((ctx.use.get(id) || 0) === 0 ? ' zero' : '') }, (ctx.use.get(id) || 0) + '/' + ctx.n);
const scoreCell = (ctx, id) => h('td', { class:'num' + (ctx.view.selected.has(id) ? ' in' : '') }, ctx.view.an.active ? (ctx.view.scores.get(id) || 0).toFixed(1) : '');

/* ---------- Bullets ---------- */
function bulletsTable(ctx){
  const itemsById = new Map(DB.items.map(i => [i.id, i])), secById = new Map(DB.sections.map(s => [s.id, s]));
  const secIdx = new Map(DB.sections.map((s, i) => [s.id, i]));
  let rows = DB.bullets.map((b, idx) => { const it = itemsById.get(b.itemId); return { b, it, sec:secById.get(it.sectionId), idx }; })
    .filter(r => (!DF.section || r.sec.id === DF.section) && matchQ(r.b.text, r.b.tags.join(' '), itemLabel(r.it)))
    .filter(r => DF.flag === 'untagged' ? !r.b.tags.length : DF.flag === 'unused' ? !(ctx.use.get(r.b.id)) : DF.flag === 'override' ? DB.variants.some(v => r.b.id in v.overrides) : true);
  rows = DF.sort ? sortRows(rows, { sec:r => secIdx.get(r.sec.id), item:r => itemLabel(r.it).toLowerCase(), text:r => r.b.text.toLowerCase(),
    tags:r => r.b.tags.length, score:r => ctx.view.scores.get(r.b.id) || 0, used:r => ctx.use.get(r.b.id) || 0, state:r => stateOf(V(), r.b.id) })
    : rows.sort((a, b) => secIdx.get(a.sec.id) - secIdx.get(b.sec.id) || DB.items.indexOf(a.it) - DB.items.indexOf(b.it) || a.idx - b.idx);
  const ids = rows.map(r => r.b.id);
  return h('div', { class:'data-body' },
    filterBar([flagSelect({ '':'All bullets', untagged:'Untagged only', unused:'Unused in every variant', override:'Has variant wording' }), h('span', { class:'hint' }, rows.length + ' of ' + DB.bullets.length)]),
    bulkBar('bullets'),
    h('div', { class:'tbl-wrap' }, h('table', { class:'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, selectAllCell(ids)), thCell('Section', 'sec'), thCell('Item', 'item'), thCell('Bullet text (master)', 'text'), thCell('Tags', 'tags'),
        thCell('Score', 'score'), thCell('State', 'state'), thCell('Used', 'used'))),
      h('tbody', {}, rows.map(r => h('tr', {},
        h('td', {}, selectCell(r.b.id)), h('td', { class:'muted' }, r.sec.title), h('td', { class:'muted' }, itemLabel(r.it)),
        h('td', { class:'wide' }, cellArea(r.b, 'text'), DB.variants.some(v => r.b.id in v.overrides) ? h('div', { class:'hint' }, 'Has variant wording in: ' + DB.variants.filter(v => r.b.id in v.overrides).map(v => v.name).join(', ')) : null),
        h('td', {}, cellTags(r.b)), scoreCell(ctx, r.b.id), h('td', {}, stateCell(r.b.id)), usedCell(ctx, r.b.id)))))),
    rows.length ? null : h('div', { class:'empty' }, 'No bullets match.'));
}

/* ---------- Items ---------- */
const labelKey = it => it.heading != null ? 'heading' : it.label != null ? 'label' : 'text';
function itemsTable(ctx){
  const secById = new Map(DB.sections.map(s => [s.id, s])), secIdx = new Map(DB.sections.map((s, i) => [s.id, i]));
  let rows = DB.items.map((it, idx) => ({ it, sec:secById.get(it.sectionId), idx }))
    .filter(r => (!DF.section || r.sec.id === DF.section) && matchQ(itemLabel(r.it), r.it.subheading, r.it.skills, r.it.tags.join(' ')))
    .filter(r => DF.flag === 'untagged' ? !r.it.tags.length : DF.flag === 'unused' ? !ctx.use.get(r.it.id) : DF.flag === 'archived' ? r.it.archived : true);
  rows = sortRows(rows, { sec:r => secIdx.get(r.sec.id) * 1e4 + r.idx, label:r => itemLabel(r.it).toLowerCase(), tags:r => r.it.tags.length,
    bullets:r => bulletsOf(DB, r.it.id).length, score:r => ctx.view.scores.get(r.it.id) || 0, used:r => ctx.use.get(r.it.id) || 0 });
  if (!DF.sort) rows.sort((a, b) => secIdx.get(a.sec.id) - secIdx.get(b.sec.id) || a.idx - b.idx);
  const ids = rows.map(r => r.it.id);
  return h('div', { class:'data-body' },
    filterBar([flagSelect({ '':'All items', untagged:'Untagged only', unused:'Unused in every variant', archived:'Archived only' }), h('span', { class:'hint' }, rows.length + ' of ' + DB.items.length)]),
    bulkBar('items'),
    h('div', { class:'tbl-wrap' }, h('table', { class:'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, selectAllCell(ids)), thCell('Section', 'sec'), thCell('Heading / label / text', 'label'), thCell('Subheading'), thCell('Dates'),
        thCell('Tags', 'tags'), thCell('Bullets', 'bullets'), thCell('Archived'), thCell('Score', 'score'), thCell('State'), thCell('Used', 'used'))),
      h('tbody', {}, rows.map(r => { const it = r.it, k = labelKey(it);
        const arch = h('input', { type:'checkbox', checked:it.archived }); arch.onchange = () => { it.archived = arch.checked; changed({ preview:false }); };
        return h('tr', {},
          h('td', {}, selectCell(it.id)), h('td', { class:'muted' }, r.sec.title),
          h('td', { class:'wide' }, k === 'text' ? cellArea(it, 'text') : cellInput(it, k)),
          h('td', {}, r.sec.type === 'entries' ? cellInput(it, 'subheading') : r.sec.type === 'skills' ? cellInput(it, 'skills') : ''),
          h('td', { class:'nowrap' }, r.sec.type === 'entries' ? h('span', { class:'dates' }, cellInput(it, 'start', 'short'), '\u2013', cellInput(it, 'end', 'short')) : ''),
          h('td', {}, cellTags(it)), h('td', { class:'num' }, r.sec.type === 'entries' ? bulletsOf(DB, it.id).length : ''),
          h('td', {}, arch), scoreCell(ctx, it.id), h('td', {}, stateCell(it.id)), usedCell(ctx, it.id));
      })))),
    rows.length ? null : h('div', { class:'empty' }, 'No items match.'));
}

/* ---------- Tags ---------- */
function tagsTable(ctx){
  const idx = tagIndex(DB), cov = coverage(ctx.view, DB), hits = ctx.view.an.vocabHits;
  let rows = [...idx.entries()].filter(([k, e]) => matchQ(e.tag));
  rows = sortRows(rows, { tag:r => r[0], items:r => r[1].items.length, bullets:r => r[1].bullets.length, total:r => r[1].items.length + r[1].bullets.length, jd:r => hits.has(r[0]) ? 1 : 0 });
  if (!DF.sort) rows.sort((a, b) => (b[1].items.length + b[1].bullets.length) - (a[1].items.length + a[1].bullets.length) || a[0].localeCompare(b[0]));
  const untaggedB = DB.bullets.filter(b => !b.tags.length).length;
  return h('div', { class:'data-body' },
    h('div', { class:'row wrap filters' }, (() => { const q = h('input', { type:'search', placeholder:'Filter tags\u2026', value:DF.q, class:'q' });
      q.addEventListener('input', () => { DF.q = q.value; renderDataKeepFocus('.q'); }); return q; })(),
      h('span', { class:'hint' }, `${idx.size} tags \u00b7 ${untaggedB} untagged bullets`)),
    ctx.view.an.active && cov.miss.length ? h('div', { class:'card pad' }, h('b', {}, 'In the job listing for "' + V().name + '" but not in its output: '),
      h('div', { class:'chips' }, cov.miss.map(k => h('span', { class:'chip miss', title:'Click to copy', onclick:() => { navigator.clipboard?.writeText(k); toast('Copied "' + k + '"'); } }, k)))) : null,
    h('div', { class:'tbl-wrap' }, h('table', { class:'tbl narrow' },
      h('thead', {}, h('tr', {}, thCell('Tag', 'tag'), thCell('Items', 'items'), thCell('Bullets', 'bullets'), thCell('Total', 'total'), thCell('In job listing', 'jd'), thCell(''))),
      h('tbody', {}, rows.map(([k, e]) => h('tr', {},
        h('td', {}, e.tag), h('td', { class:'num' }, e.items.length), h('td', { class:'num' }, e.bullets.length), h('td', { class:'num' }, e.items.length + e.bullets.length),
        h('td', { class:'num' + (hits.has(k) ? ' in' : '') }, hits.has(k) ? 'yes' : ''),
        h('td', { class:'nowrap' },
          h('button', { onclick:async () => { const n = await promptText('Rename tag "' + e.tag + '" (merges if it exists)', e.tag, 'New name'); if (n && n !== e.tag){ renameTag(DB, e.tag, n); changed({ preview:false }); renderData(); } } }, 'Rename'),
          h('button', { class:'icon', title:'Remove this tag everywhere', onclick:() => { if (confirm('Remove tag "' + e.tag + '" from ' + (e.items.length + e.bullets.length) + ' records?')){ deleteTag(DB, e.tag); changed({ preview:false }); renderData(); } } }, '\u00d7')))))))
  );
}
