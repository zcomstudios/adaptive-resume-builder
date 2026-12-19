'use strict';
/* =====================================================================
   Persistence: IndexedDB (primary), localStorage fallback,
   optional linked JSON file on disk (File System Access API: Chrome/Edge).
   ===================================================================== */
const Store = {
  _db: null, fallback: false,
  open(){
    if (this._db) return this._db;
    this._db = new Promise((res, rej) => {
      if (!('indexedDB' in globalThis)) return rej(new Error('no IndexedDB'));
      const r = indexedDB.open('adaptive-resume', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return this._db;
  },
  async get(k){
    try {
      const d = await this.open();
      return await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    } catch { this.fallback = true; return lsGet('rb2.' + k); }
  },
  async set(k, v){
    try {
      const d = await this.open();
      await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
    } catch {
      this.fallback = true;
      if (k === 'fileHandle') return; // handles cannot be serialised to localStorage
      if (!lsSet('rb2.' + k, v)) throw new Error('Storage is full or unavailable. Export a backup.');
    }
  }
};

const FileLink = {
  handle: null, granted: false, lastError: '',
  supported: typeof window !== 'undefined' && 'showSaveFilePicker' in window,
  get name(){ return this.handle?.name || ''; },
  async restore(){
    if (!this.supported) return;
    this.handle = await Store.get('fileHandle') || null;
    if (this.handle) this.granted = (await this.handle.queryPermission({ mode:'readwrite' })) === 'granted';
  },
  async reconnect(){
    if (!this.handle) return false;
    this.granted = (await this.handle.requestPermission({ mode:'readwrite' })) === 'granted';
    return this.granted;
  },
  async create(){
    this.handle = await showSaveFilePicker({ suggestedName:'resume-database.json', types:[{ description:'JSON', accept:{ 'application/json':['.json'] } }] });
    this.granted = true; await Store.set('fileHandle', this.handle);
  },
  async open(){
    const [hd] = await showOpenFilePicker({ types:[{ description:'JSON', accept:{ 'application/json':['.json'] } }] });
    const data = JSON.parse(await (await hd.getFile()).text());
    this.handle = hd; this.granted = (await hd.requestPermission({ mode:'readwrite' })) === 'granted';
    await Store.set('fileHandle', hd);
    return data;
  },
  async unlink(){ this.handle = null; this.granted = false; await Store.set('fileHandle', null); },
  async write(text){
    if (!this.handle || !this.granted) return;
    try { const w = await this.handle.createWritable(); await w.write(text); await w.close(); this.lastError = ''; }
    catch (e){ this.lastError = e.message; this.granted = false; }
  }
};

/* Multi-tab safety: other tabs are told when this one saves. */
const TAB_ID = uid();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('adaptive-resume') : null;

async function loadDatabase(){
  let data = await Store.get('db'), source = 'saved';
  if (!data){
    const cur = lsGet('rb.current'), lib = lsGet('rb.library');
    if (cur || (lib && Object.keys(lib).length)){ data = migrateLegacy(cur, lib); source = 'migrated'; }
    else { data = exampleDB(); source = 'example'; }
  }
  return { db:normalizeDB(data), source };
}
let saveTimer = 0, lastSaved = null;
function scheduleSave(db, delay = 400){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow(db), delay);
}
async function saveNow(db){
  clearTimeout(saveTimer);
  db.meta.updated = nowISO();
  try {
    await Store.set('db', JSON.parse(JSON.stringify(db)));
    lastSaved = new Date();
    channel?.postMessage({ type:'saved', from:TAB_ID });
    if (FileLink.granted) await FileLink.write(JSON.stringify(db, null, 1));
  } catch (e){ toast('Save failed: ' + e.message, 6000); }
}
