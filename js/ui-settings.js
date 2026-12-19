'use strict';
/* =====================================================================
   Settings view: storage, linked file, backup/restore, import, raw JSON.
   ===================================================================== */
function renderSettings(){
  const root = $('#view-settings');
  const size = new Blob([JSON.stringify(DB)]).size;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';
  const card = (title, ...kids) => h('section', { class:'card pad set' }, h('h2', {}, title), ...kids);

  const fileCard = FileLink.supported ? card('Linked file on disk',
    h('p', { class:'hint' }, 'Keep the database in a JSON file you control (e.g. in a synced or git-tracked folder). Every save also writes that file. Browser data stays as a working copy.'),
    FileLink.handle
      ? h('div', { class:'row wrap' }, h('span', {}, 'File: ', h('b', {}, FileLink.name), ' \u2014 ', FileLink.granted ? h('span', { class:'ok' }, 'connected') : h('span', { class:'warn' }, 'needs permission')),
          FileLink.lastError ? h('span', { class:'err' }, FileLink.lastError) : null, h('span', { class:'grow' }),
          !FileLink.granted && h('button', { class:'primary', onclick:async () => { if (await FileLink.reconnect()){ await saveNow(DB); toast('File reconnected'); } renderSettings(); renderFileBadge(); } }, 'Reconnect'),
          h('button', { onclick:async () => { await FileLink.unlink(); renderSettings(); renderFileBadge(); } }, 'Unlink'))
      : h('div', { class:'row wrap' },
          h('button', { class:'primary', onclick:async () => { try { await FileLink.create(); await saveNow(DB); toast('Linked: ' + FileLink.name); } catch (e){ if (e.name !== 'AbortError') toast(e.message); } renderSettings(); renderFileBadge(); } }, 'Save database to a new file\u2026'),
          h('button', { onclick:async () => {
            try {
              const data = await FileLink.open();
              if (!confirm('Replace the data in this browser with "' + FileLink.name + '"?')){ await FileLink.unlink(); return renderSettings(); }
              replaceDB(data); toast('Loaded and linked ' + FileLink.name);
            } catch (e){ if (e.name !== 'AbortError') toast('Could not open: ' + e.message, 5000); }
            renderSettings(); renderFileBadge();
          } }, 'Open & link an existing file\u2026')))
    : card('Linked file on disk', h('p', { class:'hint' }, 'Not supported in this browser (needs Chrome or Edge). Use Export / Import below for backups.'));

  const raw = h('textarea', { rows:14, spellcheck:'false', class:'mono' });
  const rawErr = h('div', { class:'err' });

  root.replaceChildren(h('div', { class:'settings' },
    card('Storage',
      h('p', {}, 'Data lives in this browser (', Store.fallback ? 'localStorage fallback' : 'IndexedDB', ') for this page\u2019s address. Size: ', h('b', {}, kb(size)),
        '. Last saved: ', lastSaved ? lastSaved.toLocaleTimeString() : '\u2014', '.'),
      h('p', { class:'hint' }, `${DB.sections.length} sections \u00b7 ${DB.items.length} items \u00b7 ${DB.bullets.length} bullets \u00b7 ${DB.variants.length} variants \u00b7 ${DB.snapshots.length} snapshots \u00b7 ${DB.applications.length} applications`)),
    fileCard,
    card('Backup & restore',
      h('div', { class:'row wrap' },
        h('button', { class:'primary', onclick:() => download('resume-database-' + today() + '.json', JSON.stringify(DB, null, 1)) }, 'Export database (JSON)'),
        h('button', { onclick:async () => {
          const f = await pickFile('.json,application/json'); if (!f) return;
          try {
            const data = JSON.parse(await f.text());
            if (data.library && typeof data.library === 'object' && !data.schema){ importLibrary(data.library); return; }
            if (isV1(data)){ const v = importV1(DB, data, { select:true }); changed({ structural:true }); renderVariantSelect(); toast('Imported template as variant "' + v.name + '"'); return; }
            if (!confirm('Replace ALL data in this browser with "' + f.name + '"? Export a backup first if unsure.')) return;
            replaceDB(data); toast('Database restored');
          } catch (e){ toast('Import failed: ' + e.message, 5000); }
        } }, 'Import\u2026')),
      h('p', { class:'hint' }, 'Import accepts: a database export (replaces everything), a single v1 template JSON (added as a new variant; content merged by id), or a v1 "resume-library.json" bundle (each template becomes a variant).')),
    card('Spreadsheet (CSV)',
      h('p', { class:'hint' }, 'Edit content in Excel / Google Sheets: export, edit text or tags, import. Rows match by id; rows with an empty id but a valid itemId / sectionId create new records.'),
      h('div', { class:'row wrap' },
        h('button', { onclick:() => download('bullets.csv', toCSV(bulletRows(DB), BULLET_COLS), 'text/csv') }, 'Export bullets'),
        h('button', { onclick:() => importCSV('bullets') }, 'Import bullets'),
        h('button', { onclick:() => download('items.csv', toCSV(itemRows(DB), ITEM_COLS), 'text/csv') }, 'Export items'),
        h('button', { onclick:() => importCSV('items') }, 'Import items'),
        h('button', { onclick:() => download('applications.csv', toCSV(appRows(DB), APP_COLS), 'text/csv') }, 'Export applications'))),
    card('Raw JSON',
      h('p', { class:'hint' }, 'The whole database. For bulk edits; invalid references are cleaned on apply.'),
      h('div', { class:'row' }, h('button', { onclick:() => { raw.value = JSON.stringify(DB, null, 2); } }, 'Load current'),
        h('button', { onclick:() => { try { replaceDB(JSON.parse(raw.value)); rawErr.textContent = ''; toast('Applied'); } catch (e){ rawErr.textContent = 'Invalid JSON: ' + e.message; } } }, 'Apply'), rawErr),
      raw),
    card('Start over',
      h('div', { class:'row wrap' },
        h('button', { onclick:() => { if (confirm('Replace everything with the example data?')) replaceDB(exampleDB()); } }, 'Load example'),
        h('button', { class:'danger', onclick:() => { if (confirm('Erase everything and start blank? Export a backup first.')) replaceDB(blankDB()); } }, 'Start blank')))
  ));
}
function blankDB(){
  const db = newDB();
  const add = (type, title) => { const s = newSection(type, title); db.sections.push(s); return s; };
  const sum = add('text', 'Summary'); db.items.push(newItem(sum.id, 'text'));
  add('entries', 'Experience'); add('entries', 'Projects'); add('skills', 'Skills'); add('entries', 'Education');
  db.profile.name = 'Your Name';
  const v = newVariant('Master'); db.variants.push(v); db.meta.currentVariant = v.id;
  return normalizeDB(db);
}
function replaceDB(data){
  DB = normalizeDB(data); rxCache.clear(); UI.snapshot = null;
  saveNow(DB); renderVariantSelect(); renderAll();
}
function importLibrary(lib){
  let n = 0;
  for (const [name, doc] of Object.entries(lib)){ importV1(DB, doc, { name }); n++; }
  changed({ structural:true }); renderVariantSelect();
  toast(`Imported ${n} template(s) as variants`);
}
