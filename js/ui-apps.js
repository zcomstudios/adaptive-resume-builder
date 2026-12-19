'use strict';
/* =====================================================================
   Applications view: tracker with stats, status filter, edit dialog.
   Each application links to the variant used and the snapshot actually sent.
   ===================================================================== */
const AF = { status:'open', q:'', sort:'dateApplied', dir:-1 };
const CLOSED = new Set(['Accepted', 'Rejected', 'Withdrawn', 'Ghosted']);

function renderApps(){
  const root = $('#view-apps'), st = appStats(DB), t = today();
  const pct = x => Math.round(x * 100) + '%';
  const stat = (label, value, hint) => h('div', { class:'stat', title:hint || '' }, h('div', { class:'v' }, value), h('div', { class:'l' }, label));
  const filters = { open:'Open', all:'All', ...Object.fromEntries(STATUSES.map(s => [s, s])) };
  const count = k => k === 'all' ? st.total : k === 'open' ? DB.applications.filter(a => !CLOSED.has(a.status)).length : st.byStatus[k] || 0;
  let apps = DB.applications.filter(a => AF.status === 'all' || (AF.status === 'open' ? !CLOSED.has(a.status) : a.status === AF.status))
    .filter(a => !AF.q || [a.company, a.role, a.notes, a.location, a.source, a.contact].join(' ').toLowerCase().includes(AF.q.toLowerCase()));
  const get = { company:a => a.company.toLowerCase(), role:a => a.role.toLowerCase(), status:a => STATUSES.indexOf(a.status),
    dateApplied:a => a.dateApplied || a.created.slice(0, 10), nextDate:a => a.nextDate || '9999' };
  apps = apps.slice().sort((a, b) => { const x = get[AF.sort](a), y = get[AF.sort](b); return (x > y ? 1 : x < y ? -1 : 0) * AF.dir; });
  const head = (label, key) => h('th', { class:key ? 'sortable' + (AF.sort === key ? ' on' : '') : '', onclick:key ? () => { AF.dir = AF.sort === key ? -AF.dir : 1; AF.sort = key; renderApps(); } : null },
    label + (AF.sort === key ? (AF.dir > 0 ? ' \u25b4' : ' \u25be') : ''));
  const q = h('input', { type:'search', placeholder:'Search company, role, notes\u2026', value:AF.q, class:'q' });
  q.addEventListener('input', () => { AF.q = q.value; const p = q.selectionStart; renderApps(); const n = $('#view-apps .q'); n.focus(); n.setSelectionRange(p, p); });

  root.replaceChildren(
    h('div', { class:'stats' },
      stat('Applications', st.sent, 'Sent (not just saved)'), stat('Active', st.active, 'Applied, screening, interview or offer'),
      stat('Response rate', pct(st.responseRate), 'Share of sent applications that reached screening or later'),
      stat('Interviews', st.interviews), stat('Offers', st.offers),
      stat('Follow-ups due', st.due, 'Next-action date is today or earlier')),
    h('div', { class:'row wrap filters' },
      h('div', { class:'chips' }, Object.entries(filters).map(([k, label]) =>
        h('button', { class:'chip-btn' + (AF.status === k ? ' on' : ''), onclick:() => { AF.status = k; renderApps(); } }, `${label} (${count(k)})`))),
      h('span', { class:'grow' }), q,
      h('button', { onclick:() => download('applications.csv', toCSV(appRows(DB), APP_COLS), 'text/csv') }, 'Export CSV'),
      h('button', { class:'primary', onclick:() => editApplication(null) }, '+ Add application')),
    apps.length ? h('div', { class:'tbl-wrap' }, h('table', { class:'tbl apps' },
      h('thead', {}, h('tr', {}, head('Company', 'company'), head('Role', 'role'), head('Status', 'status'), head('Applied', 'dateApplied'), head('Days'),
        head('Next action', 'nextDate'), head('Variant'), head('Sent resume'), head(''))),
      h('tbody', {}, apps.map(a => {
        const sel = h('select', { class:'status s-' + a.status.toLowerCase() }, STATUSES.map(s => h('option', { value:s }, s)));
        sel.value = a.status;
        sel.onchange = () => { setStatus(a, sel.value); changed({ preview:false }); renderApps(); };
        const v = DB.variants.find(x => x.id === a.variantId), snap = DB.snapshots.find(x => x.id === a.snapshotId);
        const overdue = a.nextDate && a.nextDate <= t && !CLOSED.has(a.status);
        return h('tr', { class:CLOSED.has(a.status) ? 'closed' : '' },
          h('td', {}, a.url ? h('a', { href:a.url, target:'_blank', rel:'noopener' }, a.company || '(no company)') : (a.company || '(no company)')),
          h('td', {}, a.role), h('td', {}, sel),
          h('td', { class:'nowrap' }, a.dateApplied), h('td', { class:'num' }, a.dateApplied ? daysBetween(a.dateApplied, t) : ''),
          h('td', { class:overdue ? 'due' : '' }, [a.nextAction, a.nextDate].filter(Boolean).join(' \u00b7 ')),
          h('td', { class:'muted' }, v ? h('a', { href:'#', onclick:e => { e.preventDefault(); switchVariant(v.id); setView('resume'); } }, v.name) : ''),
          h('td', {}, snap ? h('button', { onclick:() => openSnapshot(snap.id) }, 'View') : h('span', { class:'muted' }, 'none')),
          h('td', {}, h('button', { onclick:() => editApplication(a) }, 'Edit')));
      })))) : h('div', { class:'empty' }, DB.applications.length ? 'No applications match.' : 'No applications yet. Use "Mark applied" on a tailored resume, or add one here.')
  );
  renderNav();
}

async function editApplication(app){
  const isNew = !app;
  const a = isNew ? newApplication() : clone(app);
  const opt = { opts:{ preview:false } };
  const st = h('select', {}, STATUSES.map(s => h('option', { value:s }, s))); st.value = a.status;
  const varSel = h('select', {}, h('option', { value:'' }, '(none)'), DB.variants.map(v => h('option', { value:v.id }, v.name))); varSel.value = a.variantId || '';
  const snapSel = h('select', {}, h('option', { value:'' }, '(none)'), DB.snapshots.slice().reverse().map(s => h('option', { value:s.id }, (s.label || s.variantName) + ' \u00b7 ' + s.created.slice(0, 10))));
  snapSel.value = a.snapshotId || '';
  const body = h('div', { class:'stack app-form' },
    h('div', { class:'grid2' }, field(a, 'company', 'Company', opt), field(a, 'role', 'Role', opt)),
    h('div', { class:'grid3' }, h('label', { class:'fld' }, h('span', {}, 'Status'), st), field(a, 'dateApplied', 'Date applied', { type:'date', ...opt }), field(a, 'source', 'Source', opt)),
    h('div', { class:'grid3' }, field(a, 'location', 'Location', opt), field(a, 'salary', 'Salary / range', opt), field(a, 'contact', 'Contact', opt)),
    field(a, 'url', 'Posting URL', opt),
    h('div', { class:'grid2' }, field(a, 'nextAction', 'Next action', { ph:'e.g. follow up with recruiter', ...opt }), field(a, 'nextDate', 'Next action date', { type:'date', ...opt })),
    h('div', { class:'grid2' }, h('label', { class:'fld' }, h('span', {}, 'Resume variant used'), varSel), h('label', { class:'fld' }, h('span', {}, 'Snapshot sent'), snapSel)),
    field(a, 'notes', 'Notes', { area:true, rows:3, ...opt }),
    field(a, 'jobText', 'Job listing text (kept because postings disappear)', { area:true, rows:4, ...opt }),
    a.history.length ? h('div', { class:'hint' }, 'History: ' + a.history.map(x => x.date + ' ' + x.status).join(' \u2192 ')) : null);
  const actions = [{ label:isNew ? 'Add' : 'Save', value:'save', primary:true }];
  if (!isNew) actions.push({ label:'Delete', value:'delete' });
  const res = await modal(isNew ? 'Add application' : 'Edit application', body, actions);
  if (!res) return;
  if (res === 'delete'){
    if (!confirm('Delete this application? Its snapshot is kept.')) return;
    DB.applications = DB.applications.filter(x => x.id !== app.id);
  } else {
    const target = isNew ? a : app;
    if (!isNew) for (const f of APP_FIELDS) if (f !== 'status') target[f] = a[f];
    target.variantId = varSel.value || null; target.snapshotId = snapSel.value || null;
    if (isNew){ target.status = 'Saved'; DB.applications.push(target); }
    setStatus(target, st.value);
    target.updated = nowISO();
  }
  changed({ preview:false }); renderApps();
}
