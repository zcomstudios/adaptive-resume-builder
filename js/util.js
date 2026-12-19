'use strict';
/* Shared helpers. Plain classic script: top-level declarations are shared with the other js/ files. */

const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const splitList = s => Array.isArray(s) ? s.map(x => String(x).trim()).filter(Boolean)
  : String(s || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
const slug = s => String(s || 'resume').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'resume';
const today = () => new Date().toISOString().slice(0, 10);
const nowISO = () => new Date().toISOString();
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const escRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const rxCache = new Map();
/** Whole-phrase, case-insensitive matcher (word boundaries that respect c++, c#, node.js). */
function rx(term){
  let r = rxCache.get(term);
  if (!r){
    r = new RegExp('(?<![a-z0-9])' + escRx(term) + '(?![a-z0-9+#])', 'i');
    rxCache.set(term, r);
  }
  return r;
}

/* ---------- CSV (RFC 4180) ---------- */
function toCSV(rows, cols){
  const cell = v => {
    const s = Array.isArray(v) ? v.join(', ') : String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.map(cell).join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
function parseCSV(text){
  const rows = []; let row = [], f = '', q = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (q){
      if (c === '"'){ if (text[i + 1] === '"'){ f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ','){ row.push(f); f = ''; }
    else if (c === '\n' || c === '\r'){
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length){ row.push(f); rows.push(row); }
  const nonEmpty = rows.filter(r => r.some(x => x.trim() !== ''));
  if (!nonEmpty.length) return [];
  const head = nonEmpty[0].map(x => x.trim());
  return nonEmpty.slice(1).map(r => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])));
}

/* ---------- DOM helpers (browser only) ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})){
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
function download(name, text, type = 'application/json'){
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function pickFile(accept){
  return new Promise(res => {
    const i = h('input', { type:'file', accept, style:'display:none' });
    i.onchange = () => { res(i.files[0] || null); i.remove(); };
    document.body.append(i); i.click();
  });
}
const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
function toast(msg, ms = 2600){
  const box = $('#toasts') || document.body.appendChild(h('div', { id:'toasts' }));
  const t = h('div', { class:'toast' }, msg);
  box.append(t); setTimeout(() => t.remove(), ms);
}

