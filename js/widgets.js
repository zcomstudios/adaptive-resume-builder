'use strict';
/* Reusable editor widgets. Each binds an input to obj[key] and calls changed(). */

function field(obj, key, label, { area = false, rows = 2, ph = '', type = 'text', onInput, opts } = {}){
  const el = area ? h('textarea', { rows, placeholder:ph }) : h('input', { type, placeholder:ph });
  el.value = obj[key] ?? '';
  el.addEventListener('input', () => {
    obj[key] = type === 'number' ? (el.value === '' ? 0 : +el.value) : el.value;
    onInput && onInput(el.value); changed(opts);
  });
  return label ? h('label', { class:'fld' }, h('span', {}, label), el) : el;
}
function tagsField(obj, label = 'Tags', opts){
  const el = h('input', { type:'text', placeholder:'tags: keywords for matching, comma separated', value:(obj.tags || []).join(', ') });
  el.addEventListener('input', () => { obj.tags = splitList(el.value); changed(opts); });
  return label ? h('label', { class:'fld tags' }, h('span', {}, label), el) : h('div', { class:'tags' }, el);
}
function selectField(obj, key, label, options, cb, opts){
  const el = h('select', {}, Object.entries(options).map(([v, t]) => h('option', { value:v }, t)));
  el.value = obj[key];
  el.addEventListener('change', () => { obj[key] = el.value; cb && cb(el.value); changed(opts); });
  return label ? h('label', { class:'fld' }, h('span', {}, label), el) : el;
}
function checkbox(obj, key, title, cb, opts){
  const el = h('input', { type:'checkbox', title, checked:!!obj[key] });
  el.addEventListener('change', () => { obj[key] = el.checked; cb && cb(el.checked); changed(opts); });
  return el;
}
const toggleLabel = (obj, key, text, cb) => h('label', { class:'row chk' }, checkbox(obj, key, text, cb), text);
const badge = (text, cls = '') => h('span', { class:'badge ' + cls }, text);

/** Up / down / duplicate / delete buttons. Each handler mutates DB; a structural re-render follows. */
function moveBtns({ up, down, dup, del, what = 'item', scope = '', opts }){
  const run = fn => () => { if (fn() !== false) changed(Object.assign({ structural:true }, opts)); };
  return [
    up && h('button', { class:'icon', title:'Move up' + scope, onclick:run(up) }, '\u2191'),
    down && h('button', { class:'icon', title:'Move down' + scope, onclick:run(down) }, '\u2193'),
    dup && h('button', { class:'icon', title:'Duplicate', onclick:run(dup) }, '\u29c9'),
    del && h('button', { class:'icon', title:'Delete ' + what, onclick:run(() => confirm('Delete this ' + what + ' from the master content? It disappears from every variant.') ? del() : false) }, '\u00d7')
  ];
}

/** Collapsible card; open state persists per id. */
function collapsible(id, headKids, buildBody, { off = false } = {}){
  const body = h('div', { class:'body' });
  const card = h('div', { class:'card' + (off ? ' off' : '') });
  const caret = h('button', { class:'icon caret', title:'Expand / collapse' });
  const sync = () => {
    const open = UI.open.has(id);
    caret.textContent = open ? '\u25be' : '\u25b8';
    body.replaceChildren(); body.hidden = !open;
    if (open){ buildBody(body); updateScores(); }
  };
  caret.onclick = () => { UI.open.has(id) ? UI.open.delete(id) : UI.open.add(id); lsSet('rb2.open', [...UI.open]); sync(); };
  card.append(h('div', { class:'head' }, caret, ...headKids), body);
  sync();
  return card;
}

/** Per-variant inclusion: auto (engine decides) -> pin (always) -> off (never). */
const STATE_NEXT = { auto:'pin', pin:'off', off:'auto' };
const STATE_TIP = { auto:'Auto: included if it fits the limits (best matches first when tailoring)', pin:'Pinned: always included in this variant', off:'Off: never included in this variant' };
function stateBtn(v, id, onChange){
  const b = h('button', { class:'state' });
  const paint = () => { const s = stateOf(v, id); b.textContent = s; b.className = 'state st-' + s; b.title = STATE_TIP[s] + ' (click to change)'; };
  b.onclick = () => { setState(v, id, STATE_NEXT[stateOf(v, id)]); paint(); onChange && onChange(stateOf(v, id)); changed(); };
  paint();
  return b;
}
const isOff = (v, r) => { const s = stateOf(v, r.id); return s === 'off' || (!!r.archived && s !== 'pin'); };

/** Text that can be overridden per variant. Edits go to the override when one exists, else to master. */
function overridable(rec, { rows = 2, label = '', ph = '', onInput } = {}){
  const wrap = h('div', { class:'ovr' });
  const build = () => {
    const v = V(), has = Object.prototype.hasOwnProperty.call(v.overrides, rec.id);
    const ta = h('textarea', { rows, placeholder:ph });
    ta.value = has ? v.overrides[rec.id] : (rec.text || '');
    ta.addEventListener('input', () => {
      if (Object.prototype.hasOwnProperty.call(v.overrides, rec.id)) v.overrides[rec.id] = ta.value; else rec.text = ta.value;
      onInput && onInput(ta.value); changed();
    });
    const btn = h('button', { class:'ovr-btn' + (has ? ' on' : ''),
      title: has ? 'This variant uses its own wording. Click to discard it and use the master text.' : 'Use different wording in this variant only (master text stays unchanged)' },
      has ? 'variant wording' : 'master wording');
    btn.onclick = () => {
      if (has){ if (!confirm('Discard this variant\'s wording and go back to the master text?')) return; delete v.overrides[rec.id]; }
      else v.overrides[rec.id] = rec.text || '';
      build(); changed();
    };
    wrap.replaceChildren(...[h('div', { class:'row' }, label ? h('span', { class:'lbl' }, label) : null, h('span', { class:'grow' }), btn), ta,
      has ? h('div', { class:'hint' }, 'Master: ' + (rec.text || '(empty)')) : null].filter(Boolean));
  };
  build();
  return wrap;
}

/** Modal dialog. actions: [{ label, value, primary }]. Resolves with the chosen value (null on cancel). */
function modal(title, body, actions = [{ label:'OK', value:true, primary:true }]){
  return new Promise(res => {
    const dlg = h('dialog', { class:'modal' },
      h('form', { method:'dialog' },
        h('h2', {}, title), body,
        // primary actions come first in the DOM so Enter submits them; CSS order puts Cancel on the left
        h('div', { class:'row actions' },
          actions.map((a, i) => h('button', { value:String(i), class:a.primary ? 'primary' : '' }, a.label)),
          h('span', { class:'grow', style:'order:-1' }),
          h('button', { value:'__cancel', formnovalidate:true, style:'order:-1' }, 'Cancel'))));
    dlg.addEventListener('close', () => {
      const i = dlg.returnValue; dlg.remove();
      res(i === '' || i === '__cancel' ? null : actions[+i].value);
    });
    document.body.append(dlg); dlg.showModal();
    const first = dlg.querySelector('input,textarea,select'); if (first) first.focus();
  });
}
async function promptText(title, value = '', label = 'Name'){
  const inp = h('input', { type:'text', value, required:true });
  const ok = await modal(title, h('label', { class:'fld' }, h('span', {}, label), inp), [{ label:'OK', value:true, primary:true }]);
  return ok ? inp.value.trim() : null;
}
