'use strict';
/* =====================================================================
   App shell: state, change pipeline, view switching, toolbar, startup.
   ===================================================================== */
let DB = null;          // the database (single source of truth)
let VIEW = null;        // tailored view of the current variant (for the preview)
const UI = {
  view: lsGet('rb2.view', 'resume'), tab: lsGet('rb2.tab', 'content'), dataTab: lsGet('rb2.dataTab', 'bullets'),
  open: new Set(lsGet('rb2.open', ['profile', 'exp'])), snapshot: null
};
const V = () => curVariant(DB);
const VIEWS = { resume:'Resume', data:'Data', apps:'Applications', settings:'Settings' };

/** Every edit calls this. opts.structural re-renders the active panel; opts.preview:false skips the page. */
let previewTimer = 0;
function changed(opts = {}){
  if (!DB) return;
  if (opts.preview !== false) V().updated = nowISO();
  scheduleSave(DB);
  if (opts.structural) renderPanel();
  if (UI.view === 'resume' && opts.preview !== false){
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => { renderPreview(); if (UI.tab === 'target') renderAnalysis(); }, 110);
  }
}
function renderPanel(){
  if (UI.view === 'resume') renderResumeTab();
  else if (UI.view === 'data') renderData();
  else if (UI.view === 'apps') renderApps();
  else renderSettings();
}
function renderAll(){ renderNav(); renderPanel(); if (UI.view === 'resume') renderPreview(); }
function setView(view){
  if (!VIEWS[view]) view = 'resume';
  UI.view = view; lsSet('rb2.view', view);
  for (const k of Object.keys(VIEWS)) $('#view-' + k).hidden = k !== view;
  document.body.dataset.view = view;
  renderAll();
}
function renderNav(){
  $('#views').replaceChildren(...Object.entries(VIEWS).map(([k, t]) => h('button', { class:k === UI.view ? 'active' : '', onclick:() => setView(k) }, t,
    k === 'apps' && appStats(DB).due ? h('span', { class:'dot', title:'Follow-ups due' }, appStats(DB).due) : null)));
}
function renderVariantSelect(){
  const s = $('#variant-sel');
  s.replaceChildren(...DB.variants.map(v => h('option', { value:v.id }, v.name)));
  s.value = V().id;
}
function switchVariant(id){
  DB.meta.currentVariant = id; UI.snapshot = null;
  renderVariantSelect(); scheduleSave(DB); renderAll();
}
function renderFileBadge(){
  const b = $('#file-badge');
  if (!FileLink.handle){ b.hidden = true; return; }
  b.hidden = false;
  b.textContent = FileLink.granted ? 'file: ' + FileLink.name : 'reconnect file';
  b.className = 'file-badge' + (FileLink.granted ? '' : ' warn');
}

/* ---------- toolbar ---------- */
$('#variant-sel').onchange = e => switchVariant(e.target.value);
$('#btn-pdf').onclick = () => { if (UI.view !== 'resume') setView('resume'); window.print(); };
$('#btn-fit').onclick = fitOnePage;
$('#btn-snap').onclick = takeSnapshotInteractive;
$('#btn-apply').onclick = markApplied;
$('#file-badge').onclick = async () => {
  if (!FileLink.granted && await FileLink.reconnect()){ await saveNow(DB); toast('File reconnected'); }
  else setView('settings');
  renderFileBadge();
};
let savedTitle = document.title;
window.addEventListener('beforeprint', () => {
  if (UI.view !== 'resume') setView('resume');
  const s = UI.snapshot && DB.snapshots.find(x => x.id === UI.snapshot);
  savedTitle = document.title; document.title = s ? s.title : pdfTitle(DB, V());
});
window.addEventListener('afterprint', () => { document.title = savedTitle; });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's'){ e.preventDefault(); saveNow(DB).then(() => toast('Saved')); }
});
window.addEventListener('beforeunload', () => { if (saveTimer) saveNow(DB); });
channel?.addEventListener('message', e => {
  if (e.data?.type === 'saved' && e.data.from !== TAB_ID) $('#stale').hidden = false;
});
$('#stale-reload').onclick = () => location.reload();

/* ---------- startup ---------- */
(async () => {
  const { db, source } = await loadDatabase();
  DB = db;
  await FileLink.restore();
  if (source !== 'saved') await saveNow(DB);
  renderVariantSelect(); renderFileBadge();
  setView(UI.view);
  if (source === 'migrated') toast('Your saved v1 resumes were converted: one content database, one variant per saved template.', 7000);
  if (FileLink.handle && !FileLink.granted) toast('Linked file needs permission again: click "reconnect file" in the toolbar.', 6000);
  if (document.fonts) document.fonts.ready.then(() => UI.view === 'resume' && updatePageCount());
})();
