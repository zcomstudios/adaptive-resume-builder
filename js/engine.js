'use strict';
/* =====================================================================
   Tailoring engine: job-listing analysis, scoring, selection.
   Pure functions over (db, variant); no DOM access.
   ===================================================================== */
/** Key terms of a listing, strongest first: [{ term, weight }]. Equivalent wordings are counted together. */
function jdTerms(text, company){
  let s = workText(text, company).replace(/\u2019/g, "'");
  const found = new Map();                        // termKey -> { term, count, phrase }
  const add = (term, n = 1, phrase = false) => {
    const k = termKey(term), f = found.get(k);
    if (f) f.count += n; else found.set(k, { term:term.toLowerCase().replace(/\s+/g, ' '), count:n, phrase });
  };
  // known terms first; blank them out so their parts are not listed again
  for (const g of SCAN_ORDER){
    const uses = findTerm(s, g[0]);
    if (!uses.length) continue;
    add(uses[0].text, uses.length);
    for (const u of uses) s = s.slice(0, u.index) + '|'.repeat(u.text.length) + s.slice(u.index + u.text.length);
  }
  // phrases never cross punctuation
  for (const part of s.toLowerCase().split(/[,;:!?()[\]{}|\u2022\u2013\u2014"\n\r]+|\.(?=\s|$)|\s[-*/]\s/)){
    const toks = (part.match(/[a-z0-9][a-z0-9+#.&/\-']*[a-z0-9+#]|[a-z0-9]/g) || [])
      .flatMap(t => t.includes('/') ? t.split('/') : [t]).map(t => t.replace(/'s$/, ''));
    toks.forEach((t, i) => {
      if (isStopWord(t)) return;
      const weak = isWeakWord(t), next = toks[i + 1];
      if (!weak) add(t);
      if (next && !isStopWord(next) && !(weak && isWeakWord(next))) add(t + ' ' + next, 1, true);
    });
  }
  // a phrase and its words say the same thing once: keep the phrase unless its main word also stands alone
  for (const [k, f] of [...found]){
    if (!f.phrase) continue;
    if (f.count < 2){ found.delete(k); continue; }
    const words = f.term.split(' '), alone = w => found.get(termKey(w));
    if (words.some(w => isWeakWord(w)) && words.some(w => !isWeakWord(w) && alone(w)?.count > f.count)) found.delete(k);
    else for (const w of words) if (alone(w) && !alone(w).phrase && alone(w).count <= f.count) found.delete(termKey(w));
  }
  return [...found.values()]
    .map(f => ({ term:f.term, weight:f.count * (f.phrase ? 1.6 : 1) })).sort((a, b) => b.weight - a.weight);
}
const skillKey = s => s.toLowerCase().replace(/\s*\(.*\)$/, '').trim();
function vocabulary(db){
  const v = new Set();
  for (const r of [...db.items, ...db.bullets]) r.tags.forEach(t => v.add(t.toLowerCase()));
  for (const i of db.items) if (i.skills) splitList(i.skills).forEach(s => v.add(skillKey(s)));
  v.delete(''); return v;
}
function analyze(db, v){
  const jd = v.target.jobText || '', manual = splitList(v.target.keywords).map(k => k.toLowerCase());
  const an = { active:false, terms:new Map(), jd, keyTerms:[], vocabHits:new Set() };
  if (!jd.trim() && !manual.length) return an;
  an.active = true;
  const seen = new Set();                         // one entry per meaning; earlier sources win
  const add = (term, weight) => {
    const k = termKey(term);
    if (!k || seen.has(k)) return;
    seen.add(k); an.terms.set(term, weight); an.keyTerms.push(term);
  };
  for (const k of manual) add(k, 4);
  for (const t of vocabulary(db)){
    const uses = findTerm(jd, t);
    if (!uses.length) continue;
    an.vocabHits.add(t);
    add(uses[0].text.toLowerCase().replace(/\s+/g, ' '), 1 + Math.min(uses.length, 3));   // shown in the listing's wording
  }
  for (const { term, weight } of jdTerms(jd, resolveParams(db, v).company).slice(0, 60)) add(term, 0.4 * Math.min(weight, 3));
  return an;
}
function scoreText(text, tags, an){
  if (!an.active) return 0;
  const keys = new Set((tags || []).map(termKey));
  let s = 0;
  for (const [t, w] of an.terms){ if (keys.has(termKey(t))) s += 2 * w; else if (hasTerm(text, t)) s += w; }
  return s;
}
/** Pinned first, then score (when auto), then original order. Output order: relevance or original. */
function rankPick(list, max, auto, scoreOf, byRelevance, isPinned){
  const rows = list.map((x, idx) => ({ x, idx, s:scoreOf(x), p:isPinned(x) ? 1 : 0 }));
  const ranked = [...rows].sort((a, b) => b.p - a.p || (auto ? b.s - a.s : 0) || a.idx - b.idx);
  let keep = max > 0 ? ranked.slice(0, max) : ranked;
  if (!(auto && byRelevance)) keep = [...keep].sort((a, b) => a.idx - b.idx);
  return keep;
}
const textOf = (v, rec) => v.overrides[rec.id] ?? rec.text ?? '';

/**
 * Resolves a variant against the database.
 * view = { an, variant, sections:[{ sec, cfg, items:[{ it, text, bullets:[{ b, text }], skills }] }], scores, selected }
 */
function tailor(db, v){
  const an = analyze(db, v), auto = !!v.target.autoTailor && an.active;
  const view = { an, variant:v, sections:[], scores:new Map(), selected:new Set() };
  const bScore = b => scoreText(textOf(v, b), b.tags, an);
  const eligible = r => { const s = stateOf(v, r.id); return s === 'pin' || (s !== 'off' && !r.archived); };
  const pinned = r => stateOf(v, r.id) === 'pin';
  for (const sec of orderedSections(db, v)){
    const cfg = secCfg(v, sec.id);
    const all = itemsOf(db, sec.id);
    for (const it of all){
      let s;
      if (sec.type === 'entries'){
        const bs = bulletsOf(db, it.id);
        bs.forEach(b => view.scores.set(b.id, bScore(b)));
        s = scoreText([it.heading, it.subheading].join(' '), it.tags, an)
          + 0.5 * bs.filter(eligible).reduce((a, b) => a + view.scores.get(b.id), 0);
      } else if (sec.type === 'skills') s = scoreText(it.label + ' ' + it.skills, it.tags, an);
      else s = scoreText(textOf(v, it), it.tags, an);
      view.scores.set(it.id, s);
    }
    if (!cfg.enabled) continue;
    const keep = rankPick(all.filter(eligible), sec.type === 'text' ? 1 : +cfg.maxItems || 0, auto,
      it => view.scores.get(it.id), cfg.sort === 'relevance', pinned);
    const out = { sec, cfg, items:[] };
    for (const { x:it } of keep){
      view.selected.add(it.id);
      const o = { it, text:textOf(v, it), bullets:[], skills:[] };
      if (sec.type === 'entries'){
        const pick = rankPick(bulletsOf(db, it.id).filter(eligible), +cfg.maxBullets || 0, auto, b => view.scores.get(b.id), false, pinned);
        o.bullets = pick.map(({ x:b }) => { view.selected.add(b.id); return { b, text:textOf(v, b) }; });
      }
      if (sec.type === 'skills'){
        let sk = splitList(it.skills);
        if (auto){
          const wanted = new Set([...an.terms.keys()].map(termKey));
          const hit = s => hasTerm(an.jd, skillKey(s)) || wanted.has(termKey(s));
          sk = [...sk.filter(hit), ...sk.filter(s => !hit(s))];
        }
        o.skills = sk;
      }
      out.items.push(o);
    }
    if (out.items.length) view.sections.push(out);
  }
  return view;
}
/** Plain text of the tailored output (used for keyword coverage). */
function viewText(view){
  const parts = [];
  for (const o of view.sections){
    parts.push(o.sec.title);
    for (const i of o.items) parts.push(i.it.heading, i.it.subheading, i.it.label, i.text, ...i.skills, ...i.bullets.map(b => b.text));
  }
  return parts.filter(Boolean).join('\n');
}
/** hit / miss key terms. via: term -> your wording, when the output only uses an equivalent one ("kubernetes" -> "k8s"). */
function coverage(view, db){
  const an = view.an;
  if (!an.active) return { pct:0, hit:[], miss:[], via:new Map() };
  const text = viewText(view), tags = new Set();
  for (const r of [...db.items, ...db.bullets]) if (view.selected.has(r.id)) r.tags.forEach(t => tags.add(termKey(t)));
  const hit = [], miss = [], via = new Map();
  for (const k of an.keyTerms){
    const uses = findTerm(text, k);
    (uses.length || tags.has(termKey(k)) ? hit : miss).push(k);
    if (uses.length && !uses.some(u => foldTerm(u.text) === foldTerm(k))) via.set(k, uses[0].text);
  }
  return { pct: Math.round(100 * hit.length / Math.max(1, an.keyTerms.length)), hit, miss, via };
}
/** id -> number of variants whose output includes it. */
function usage(db){
  const m = new Map();
  for (const v of db.variants) for (const id of tailor(db, v).selected) m.set(id, (m.get(id) || 0) + 1);
  return m;
}
