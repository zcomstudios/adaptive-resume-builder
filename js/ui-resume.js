'use strict';
/* =====================================================================
   Resume view: editor panel (content / target / design / variants) + live page.
   ===================================================================== */
const RESUME_TABS = { content:'Content', target:'Target job', design:'Design', variants:'Variants' };
let pageInfo = { margin:0.6, ph:11 };

function renderResumeTab(){
  $('#tabs').replaceChildren(...Object.entries(RESUME_TABS).map(([k, t]) =>
    h('button', { class:k === UI.tab ? 'active' : '', onclick:() => { UI.tab = k; lsSet('rb2.tab', k); renderResumeTab(); } }, t)));
  const panel = $('#panel'), st = panel.scrollTop;
  $('#tab-body').replaceChildren(...({ content:tabContent, target:tabTarget, design:tabDesign, variants:tabVariants }[UI.tab] || tabContent)());
  panel.scrollTop = st;
  updateScores();
  if (UI.tab === 'target') renderAnalysis();
}

/* ---------- Content ---------- */
function tabContent(){
  const v = V(), p = DB.profile, out = [];
  out.push(h('div', { class:'hint' }, 'Text and tags are master content shared by all variants. ',
    badge('auto/pin/off', 'st'), ', section order and limits, ', badge('variant wording', 'vw'), ' apply only to ', h('b', {}, v.name), '.'));

  out.push(collapsible('profile', [h('span', { class:'ttl' }, 'Profile & contact')], b => b.append(
    h('div', { class:'grid2' }, field(p, 'name', 'Full name'), field(p, 'title', 'Headline / title', { ph:'{{role}}' })),
    h('div', { class:'grid3' }, field(p, 'email', 'Email'), field(p, 'phone', 'Phone'), field(p, 'location', 'Location')),
    field(p, 'links', 'Links (one per line: label | url)', { area:true, rows:2, ph:'github.com/me | https://github.com/me' }))));

  out.push(collapsible('params', [h('span', { class:'ttl' }, 'Parameters'), badge(DB.params.length)], b => {
    b.append(h('div', { class:'hint' }, 'Write {{key}} anywhere. The variant value wins when set; otherwise the default is used.'),
      h('div', { class:'prm head' }, h('span', {}, 'key'), h('span', {}, 'default (all variants)'), h('span', {}, 'this variant'), h('span')));
    DB.params.forEach((pr, i) => {
      const vp = () => v.params.find(x => x.key === pr.key);
      const keyIn = field(pr, 'key', null, { ph:'key' });
      let oldKey = pr.key;
      keyIn.addEventListener('change', () => {
        for (const vv of DB.variants) for (const x of vv.params) if (x.key === oldKey) x.key = pr.key;
        oldKey = pr.key; changed();
      });
      const varIn = h('input', { type:'text', placeholder:'(default)', value:vp()?.value || '' });
      varIn.addEventListener('input', () => { (vp() || varParam(DB, v, pr.key)).value = varIn.value; changed(); });
      b.append(h('div', { class:'prm' }, keyIn, field(pr, 'value', null, { ph:'default' }), varIn,
        h('button', { class:'icon', title:'Remove parameter', onclick:() => {
          DB.params.splice(i, 1);
          for (const vv of DB.variants) vv.params = vv.params.filter(x => x.key !== pr.key);
          changed({ structural:true });
        } }, '\u00d7')));
    });
    b.append(h('button', { onclick:() => { DB.params.push({ key:'', value:'' }); changed({ structural:true }); } }, '+ Parameter'));
  }));

  if (v.order.length) out.push(h('div', { class:'row wrap', id:'own-order' }, h('span', { class:'hint grow' }, 'This variant has its own section order.'),
    h('button', { title:'Go back to the order shared by all variants', onclick:() => { v.order = []; changed({ structural:true }); } }, 'Use shared order'),
    h('button', { title:'Variants with their own order keep it', onclick:() => { shareOrder(DB, v); changed({ structural:true }); toast('Section order is now the shared one'); } }, 'Make this the shared order')));
  for (const sec of orderedSections(DB, v)) out.push(sectionCard(sec));

  const typeSel = h('select', {}, Object.entries(SECTION_TYPES).map(([k, t]) => h('option', { value:k }, t.label)));
  out.push(h('div', { class:'row' }, h('div', { class:'grow' }, typeSel), h('button', { onclick:() => {
    const s = newSection(typeSel.value); DB.sections.push(s); UI.open.add(s.id); changed({ structural:true });
  } }, '+ Section')));
  return out;
}
function sectionCard(sec){
  const v = V(), cfg = secCfg(v, sec.id);
  const ttl = h('span', { class:'ttl' }, sec.title || '(untitled)');
  return collapsible(sec.id, [
    checkbox(cfg, 'enabled', 'Include this section in this variant', null, { structural:true }), ttl, badge(sec.type),
    ...moveBtns({ what:'section', up:() => moveSection(DB, v, sec, -1), down:() => moveSection(DB, v, sec, 1), scope:' in this variant',
      dup:() => duplicateSection(DB, sec), del:() => deleteSection(DB, sec.id) })
  ], b => {
    b.append(h('div', { class:'grid2' }, field(sec, 'title', 'Section title', { onInput:t => ttl.textContent = t || '(untitled)' }),
      selectField(sec, 'placement', 'Column (two-column layout)', { main:'Main', side:'Sidebar' })));
    const vs = [];
    if (sec.type !== 'text') vs.push(field(cfg, 'maxItems', 'Max items (0 = all)', { type:'number' }));
    if (sec.type === 'entries') vs.push(field(cfg, 'maxBullets', 'Max bullets / item', { type:'number' }));
    if (sec.type !== 'text') vs.push(selectField(cfg, 'sort', 'Order', { original:'Keep my order', relevance:'Best match first' }));
    if (vs.length) b.append(h('div', { class:'vbox' }, h('div', { class:'vlbl' }, 'This variant'), h('div', { class:'grid3' }, ...vs)));
    if (sec.type === 'text') b.append(h('div', { class:'hint' }, 'One version is shown: the pinned one, else the best match for the target job, else the first.'));
    for (const it of itemsOf(DB, sec.id)) b.append(itemCard(sec, it));
    b.append(h('button', { onclick:() => { const it = newItem(sec.id, sec.type); DB.items.push(it); UI.open.add(it.id); changed({ structural:true }); } },
      sec.type === 'text' ? '+ Version' : '+ Item'));
  }, { off:!cfg.enabled });
}
function itemCard(sec, it){
  const v = V();
  const label = () => itemLabel(it).slice(0, 90);
  const ttl = h('span', { class:'ttl sub' }, label());
  const arch = it.archived ? badge('archived') : null;
  const card = collapsible(it.id, [
    stateBtn(v, it.id, () => card.classList.toggle('off', isOff(v, it))), ttl, arch,
    h('span', { class:'score', 'data-score':it.id }),
    ...moveBtns({ up:() => moveRecord(DB.items, it, -1, x => x.sectionId === it.sectionId), down:() => moveRecord(DB.items, it, 1, x => x.sectionId === it.sectionId),
      dup:() => duplicateItem(DB, it), del:() => deleteItem(DB, it.id) })
  ], b => itemBody(b, sec, it, () => ttl.textContent = label()), { off:isOff(v, it) });
  return card;
}
function itemBody(b, sec, it, relabel){
  const archive = toggleLabel(it, 'archived', 'Archived (hidden in all variants unless pinned)', null);
  archive.querySelector('input').addEventListener('change', () => changed({ structural:true }));
  if (sec.type === 'entries'){
    b.append(
      h('div', { class:'grid2' }, field(it, 'heading', 'Heading (role / degree / name)', { onInput:relabel }), field(it, 'subheading', 'Subheading (organisation)')),
      h('div', { class:'grid3' }, field(it, 'location', 'Location'), field(it, 'start', 'Start'), field(it, 'end', 'End')),
      tagsField(it), archive, h('h3', {}, 'Bullets'));
    for (const bl of bulletsOf(DB, it.id)) b.append(bulletRow(bl));
    b.append(h('button', { onclick:() => { DB.bullets.push(newBullet(it.id)); changed({ structural:true }); } }, '+ Bullet'));
  } else if (sec.type === 'skills'){
    b.append(field(it, 'label', 'Group label', { onInput:relabel }),
      field(it, 'skills', 'Skills (comma separated; matches move first when tailoring)', { area:true, rows:2 }), tagsField(it), archive);
  } else {
    b.append(overridable(it, { rows:sec.type === 'text' ? 4 : 2, label:'Text', onInput:relabel }), tagsField(it), archive);
  }
}
function bulletRow(bl){
  const v = V();
  const row = h('div', { class:'bullet' + (isOff(v, bl) ? ' off' : '') });
  row.append(
    stateBtn(v, bl.id, () => row.classList.toggle('off', isOff(v, bl))),
    overridable(bl, { rows:2, ph:'Achievement. Supports **bold** and {{params}}.' }),
    h('div', { class:'ctr' }, h('span', { class:'score', 'data-score':bl.id }),
      ...moveBtns({ what:'bullet', up:() => moveRecord(DB.bullets, bl, -1, x => x.itemId === bl.itemId), down:() => moveRecord(DB.bullets, bl, 1, x => x.itemId === bl.itemId),
        dup:() => duplicateBullet(DB, bl), del:() => deleteBullet(DB, bl.id) })),
    h('span'), tagsField(bl, null));
  return row;
}
function updateScores(){
  if (!VIEW) return;
  for (const el of $$('[data-score]')){
    const id = el.dataset.score, s = VIEW.scores.get(id), sel = VIEW.selected.has(id);
    el.textContent = VIEW.an.active && s != null ? s.toFixed(1) : '';
    el.className = 'score' + (sel ? ' sel' : ' out');
    el.title = (sel ? 'In the output' : 'Not in the output') + (VIEW.an.active ? ' (relevance score)' : '');
  }
}

/* ---------- Target job ---------- */
function tabTarget(){
  const v = V(), t = v.target;
  return [
    h('div', { class:'grid2' }, field(varParam(DB, v, 'role'), 'value', 'Target role  {{role}}'), field(varParam(DB, v, 'company'), 'value', 'Company  {{company}}')),
    field(t, 'url', 'Job posting URL'),
    field(t, 'jobText', 'Job listing text', { area:true, rows:12, ph:'Paste the full job description. Matching updates live.' }),
    field(t, 'keywords', 'Extra keywords to boost (comma separated)', { ph:'e.g. kafka, platform, mentoring' }),
    h('div', { class:'row wrap' }, toggleLabel(t, 'autoTailor', 'Auto-tailor selection & order'), toggleLabel(t, 'highlight', 'Highlight matches (screen only)')),
    h('div', { class:'hint' }, 'Scores each item, bullet and summary version against the listing (tags count double), then keeps the best within each section\u2019s limits. Pinned content always stays.'),
    h('div', { id:'analysis', class:'card pad' }),
    h('div', { class:'row' },
      h('button', { onclick:() => { if (confirm('Clear the job listing and keywords for this variant?')){ t.jobText = ''; t.keywords = ''; t.url = ''; changed({ structural:true }); } } }, 'Clear target'),
      h('span', { class:'grow' }),
      h('button', { class:'primary', onclick:markApplied }, 'Mark applied\u2026'))
  ];
}
function renderAnalysis(){
  const box = $('#analysis'); if (!box || !VIEW) return;
  if (!VIEW.an.active){ box.replaceChildren(h('div', { class:'hint' }, 'No job listing yet. Paste one above to see keyword coverage.')); return; }
  const cov = coverage(VIEW, DB);
  box.replaceChildren(
    h('div', { class:'row' }, h('strong', {}, 'Keyword coverage: ' + cov.pct + '%'), h('span', { class:'grow' }), h('span', { class:'hint' }, cov.hit.length + ' / ' + VIEW.an.keyTerms.length + ' key terms')),
    h('div', { class:'meter' }, h('div', { style:'width:' + cov.pct + '%' })),
    h('h3', {}, 'In your tailored resume'), h('div', { class:'chips' }, cov.hit.map(k => h('span', { class:'chip hit',
      title:cov.via.has(k) ? 'Same meaning, different wording. Some screening software only matches the exact wording, so consider using the listing\u2019s.' : null },
      k + (cov.via.has(k) ? ' (you wrote ' + cov.via.get(k) + ')' : '')))),
    h('h3', {}, 'Missing (click to copy)'), h('div', { class:'chips' }, cov.miss.map(k => h('span', { class:'chip miss', title:'Not in the output. Add a bullet or tag only if it is true.',
      onclick:() => { navigator.clipboard?.writeText(k); toast('Copied "' + k + '"'); } }, k))),
    h('div', { class:'hint' }, 'Your tags/skills the listing mentions: ' + ([...VIEW.an.vocabHits].join(', ') || 'none')));
}

/* ---------- Design ---------- */
function tabDesign(){
  const th = V().theme;
  const color = h('input', { type:'color', value:th.accent, class:'color' }); color.oninput = () => { th.accent = color.value; changed(); };
  return [
    h('div', { class:'grid2' },
      selectField(th, 'layout', 'Layout', { classic:'Classic (centered)', compact:'Compact (dense header)', modern:'Modern (two-column)' }),
      selectField(th, 'font', 'Font', { sans:'Helvetica / Arial', system:'System UI', humanist:'Calibri / Humanist', serif:'Georgia', garamond:'Garamond' })),
    h('div', { class:'grid3' }, field(th, 'size', 'Font size (pt)', { type:'number' }), field(th, 'margin', 'Margins (in)', { type:'number' }), h('label', { class:'fld' }, h('span', {}, 'Accent'), color)),
    h('div', { class:'grid3' },
      selectField(th, 'density', 'Spacing', { tight:'Tight', compact:'Compact', normal:'Normal', airy:'Airy' }),
      selectField(th, 'paper', 'Paper', { letter:'US Letter', a4:'A4' }),
      field(th, 'zoom', 'Preview zoom %', { type:'number' })),
    toggleLabel(th, 'guides', 'Show page-break guides (screen only)'),
    h('div', { class:'row' }, h('button', { onclick:() => {
      if (!confirm('Apply this design to all ' + DB.variants.length + ' variants?')) return;
      for (const x of DB.variants) x.theme = clone(th); changed(); toast('Design copied to all variants');
    } }, 'Use this design in all variants')),
    h('div', { class:'hint' }, 'Design is saved per variant. "Fit 1 page" in the toolbar steps spacing, size and margins down until it fits.')
  ];
}
function fitOnePage(){
  if (UI.snapshot) return toast('Close the snapshot first.');
  const th = V().theme, order = ['airy', 'normal', 'compact', 'tight'];
  for (let guard = 0; guard < 40 && pageCount() > 1; guard++){
    const di = order.indexOf(th.density);
    if (di >= 0 && di < 2) th.density = order[di + 1];
    else if (th.size > 9.5) th.size = Math.round((th.size - 0.25) * 100) / 100;
    else if (th.margin > 0.45) th.margin = Math.round((th.margin - 0.05) * 100) / 100;
    else if (th.density !== 'tight') th.density = 'tight';
    else if (th.size > 9) th.size = Math.round((th.size - 0.25) * 100) / 100;
    else break;
    renderPreview();
  }
  if (pageCount() > 1) toast('Still over one page at the smallest readable settings. Lower section limits or switch items off.', 5000);
  changed({ structural:UI.tab === 'design' });
}

/* ---------- Variants & snapshots ---------- */
function tabVariants(){
  const cur = V();
  const appsFor = id => DB.applications.filter(a => a.variantId === id).length;
  const snapsFor = id => DB.snapshots.filter(s => s.variantId === id);
  const rows = DB.variants.map(v => h('div', { class:'lib-item' + (v === cur ? ' cur' : '') },
    h('div', { class:'grow' }, h('a', { href:'#', onclick:e => { e.preventDefault(); switchVariant(v.id); } }, v.name),
      h('br'), h('small', {}, `${snapsFor(v.id).length} snapshots \u00b7 ${appsFor(v.id)} applications \u00b7 edited ${new Date(v.updated).toLocaleDateString()}`)),
    h('button', { onclick:async () => { const n = await promptText('Rename variant', v.name); if (n){ v.name = n; changed({ structural:true }); renderVariantSelect(); } } }, 'Rename'),
    h('button', { onclick:async () => { const n = await promptText('Duplicate variant', v.name + ' (copy)'); if (n){ const c = duplicateVariant(DB, v, n); switchVariant(c.id); } } }, 'Duplicate'),
    h('button', { class:'icon', title:'Delete variant', onclick:() => {
      if (DB.variants.length === 1) return toast('Keep at least one variant.');
      if (!confirm(`Delete variant "${v.name}"? Master content, snapshots and applications are kept.`)) return;
      deleteVariant(DB, v.id); switchVariant(DB.meta.currentVariant);
    } }, '\u00d7')));
  const snaps = snapsFor(cur.id).slice().reverse();
  return [
    h('div', { class:'hint' }, 'A variant is a saved selection, wording and design over the master content: one per role type or per application. It never copies content, so master edits reach every variant.'),
    h('h3', {}, 'Variants (' + DB.variants.length + ')'), h('div', { class:'card' }, rows),
    h('div', { class:'row' },
      h('button', { onclick:async () => { const n = await promptText('New variant (starts with default settings)', ''); if (n){ const nv = newVariant(n); nv.theme = clone(cur.theme); DB.variants.push(nv); switchVariant(nv.id); } } }, '+ New variant'),
      h('button', { onclick:async () => { const n = await promptText('Duplicate current variant', cur.name + ' (copy)'); if (n) switchVariant(duplicateVariant(DB, cur, n).id); } }, 'Duplicate current')),
    field(cur, 'notes', 'Notes for "' + cur.name + '"', { area:true, rows:2, opts:{ preview:false } }),
    h('h3', {}, 'Snapshots of "' + cur.name + '" (' + snaps.length + ')'),
    h('div', { class:'hint' }, 'A snapshot freezes the exact resume as rendered. Later content edits do not change it. "Mark applied" takes one automatically.'),
    snaps.length ? h('div', { class:'card' }, snaps.map(snapshotRow)) : h('div', { class:'hint' }, 'None yet.'),
    h('button', { onclick:takeSnapshotInteractive }, 'Take snapshot now')
  ];
}
function snapshotRow(s){
  const apps = DB.applications.filter(a => a.snapshotId === s.id);
  return h('div', { class:'lib-item' },
    h('div', { class:'grow' }, s.label || 'Snapshot', h('br'), h('small', {}, new Date(s.created).toLocaleString() + (apps.length ? ' \u00b7 used by ' + apps.map(a => a.company || '?').join(', ') : ''))),
    h('button', { onclick:() => openSnapshot(s.id) }, 'View'),
    h('button', { class:'icon', title:'Delete snapshot', onclick:() => {
      if (!confirm('Delete this snapshot?' + (apps.length ? ' Linked applications lose their copy of what was sent.' : ''))) return;
      DB.snapshots = DB.snapshots.filter(x => x.id !== s.id);
      for (const a of apps) a.snapshotId = null;
      if (UI.snapshot === s.id) UI.snapshot = null;
      changed({ structural:true });
    } }, '\u00d7'));
}
function takeSnapshot(label){
  const v = V(), view = tailor(DB, v), r = renderResume(DB, v, view, { highlight:false });
  const s = { id:uid(), variantId:v.id, variantName:v.name, created:nowISO(), label:label || '', html:r.html, pageClass:r.pageClass,
    pageVars:r.pageVars, pageCss:r.pageCss, text:viewText(view), title:pdfTitle(DB, v), jobText:v.target.jobText, url:v.target.url };
  DB.snapshots.push(s);
  return s;
}
async function takeSnapshotInteractive(){
  const label = await promptText('Snapshot label', V().name + ' \u2013 ' + today(), 'Label');
  if (label == null) return;
  takeSnapshot(label); changed({ structural:true }); toast('Snapshot saved');
}
function openSnapshot(id){ UI.snapshot = id; setView('resume'); renderPreview(); }

async function markApplied(){
  const v = V(), prm = resolveParams(DB, v);
  const a = newApplication({ company:prm.company || '', role:prm.role || '', url:v.target.url || '', dateApplied:today(), status:'Applied',
    jobText:v.target.jobText || '', variantId:v.id });
  const body = h('div', { class:'stack' },
    h('div', { class:'grid2' }, field(a, 'company', 'Company', { opts:{ preview:false } }), field(a, 'role', 'Role', { opts:{ preview:false } })),
    h('div', { class:'grid2' }, field(a, 'dateApplied', 'Date applied', { type:'date', opts:{ preview:false } }), field(a, 'source', 'Source (board, referral\u2026)', { opts:{ preview:false } })),
    field(a, 'url', 'Posting URL', { opts:{ preview:false } }),
    field(a, 'notes', 'Notes', { area:true, rows:2, opts:{ preview:false } }),
    h('div', { class:'hint' }, `Saves a snapshot of "${v.name}" exactly as it looks now, plus the job listing text, and adds the application to the tracker.`));
  const go = await modal('Mark applied', body, [{ label:'Save application', value:'save', primary:true }, { label:'Save & open tracker', value:'open' }]);
  if (!go) return;
  const s = takeSnapshot('Applied: ' + [a.company, a.role].filter(Boolean).join(' \u2013 '));
  a.snapshotId = s.id; a.history = [{ date:a.dateApplied || today(), status:'Applied' }];
  DB.applications.push(a);
  changed({ structural:true });
  toast('Application saved with snapshot');
  if (go === 'open') setView('apps');
}

/* ---------- Page preview ---------- */
function renderPreview(){
  const v = V(), pg = $('#page'), banner = $('#snap-banner');
  VIEW = tailor(DB, v);
  let r = null;
  const s = UI.snapshot && DB.snapshots.find(x => x.id === UI.snapshot);
  if (s){
    r = { html:s.html, pageClass:s.pageClass, pageVars:s.pageVars, pageCss:s.pageCss, margin:parseFloat(s.pageVars['--m']), paper:{ h:parseFloat(s.pageVars['--ph']) } };
    banner.hidden = false;
    banner.replaceChildren(h('span', { class:'grow' }, h('b', {}, 'Snapshot (read-only): '), (s.label || s.variantName) + ' \u00b7 ' + new Date(s.created).toLocaleString()),
      h('button', { onclick:() => window.print() }, 'Download PDF'), h('button', { onclick:() => { UI.snapshot = null; renderPreview(); } }, 'Close'));
  } else {
    UI.snapshot = null; banner.hidden = true;
    r = renderResume(DB, v, VIEW);
  }
  pg.className = r.pageClass + (v.theme.guides ? ' guides' : '') + (s ? ' frozen' : '');
  pg.removeAttribute('style');
  for (const [k, val] of Object.entries(r.pageVars)) pg.style.setProperty(k, val);
  pg.style.zoom = (v.theme.zoom || 100) / 100;
  $('#page-style').textContent = r.pageCss;
  pg.innerHTML = s ? sanitizeHTML(r.html) : r.html;
  pageInfo = { margin:r.margin, ph:r.paper.h };
  updatePageCount();
  updateScores();
}
/** Snapshots may come from imported files: strip anything executable before display. */
function sanitizeHTML(html){
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,style,form,base').forEach(e => e.remove());
  for (const el of doc.querySelectorAll('*')) for (const a of [...el.attributes]){
    if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action|formaction)$/i.test(a.name) && !/^(https?:|mailto:|#)/i.test(a.value.trim()))) el.removeAttribute(a.name);
  }
  return doc.body.firstChild.innerHTML;
}
function pageCount(){
  const pg = $('#page'), z = pg.style.zoom;
  pg.style.zoom = 1; pg.style.minHeight = '0';
  const contentH = pg.scrollHeight / 96 - 2 * pageInfo.margin;
  pg.style.zoom = z; pg.style.minHeight = '';
  // slack: print fragmentation (break-inside: avoid) can push the last line over
  return Math.max(1, Math.ceil((contentH + 0.15) / (pageInfo.ph - 2 * pageInfo.margin)));
}
function updatePageCount(){
  const n = pageCount(), el = $('#pages');
  el.textContent = n + (n === 1 ? ' page' : ' pages');
  el.classList.toggle('warn', n > 1);
}
