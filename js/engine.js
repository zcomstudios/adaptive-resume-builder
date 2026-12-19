'use strict';
/* =====================================================================
   Tailoring engine: job-listing analysis, scoring, selection.
   Pure functions over (db, variant); no DOM access.
   ===================================================================== */
const STOP = new Set(('a about above across after again all also am an and any are as at be been before being below between both but by can could did do does doing down during each either etc few for from further had has have having he her here hers him his how i if in into is it its itself just me more most must my no nor not now of off on once only or other our ours out over own per same she should so some such than that the their theirs them then there these they this those through to too under until up upon us very via was we were what when where which while who whom why will with within without would you your yours '
 + 'ability able apply applicants based benefits candidate candidates company day days degree desired duties e.g employer environment equal excellent experience experienced familiarity fast-paced full good great help highly i.e ideal including include includes job join knowledge least looking make minimum new opportunity paced plus position preferred proficiency proficient qualifications related relevant required requirements responsibilities role salary skills strong team teams time understanding work working world year years using use well like closely ensure may want need needs hiring seeking nice bonus love responsible must-have nice-to-have we\'re you\'ll you\'re').split(/\s+/));

function jdTerms(text){
  const toks = String(text).toLowerCase().match(/[a-z0-9][a-z0-9+#./\-']*[a-z0-9+#]|[a-z0-9]/g) || [];
  const freq = new Map(), add = t => freq.set(t, (freq.get(t) || 0) + 1);
  const ok = t => t.length > 1 && !STOP.has(t) && !/^[\d.\-/]+$/.test(t);
  for (let i = 0; i < toks.length; i++){
    if (!ok(toks[i])) continue;
    add(toks[i]);
    if (i + 1 < toks.length && ok(toks[i + 1])) add(toks[i] + ' ' + toks[i + 1]);
  }
  return [...freq].filter(([t, c]) => !t.includes(' ') || c >= 2)
    .map(([t, c]) => [t, c * (t.includes(' ') ? 1.6 : 1)]).sort((a, b) => b[1] - a[1]);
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
  for (const t of vocabulary(db)){
    const m = jd.match(new RegExp(rx(t).source, 'gi'));
    if (m){ an.terms.set(t, 1 + Math.min(m.length, 3)); an.vocabHits.add(t); }
  }
  for (const k of manual) an.terms.set(k, 4);
  const top = jdTerms(jd).slice(0, 30);
  for (const [t, c] of top) if (!an.terms.has(t)) an.terms.set(t, 0.4 * Math.min(c, 3));
  an.keyTerms = [...new Set([...manual, ...an.vocabHits, ...top.map(x => x[0])])];
  return an;
}
function scoreText(text, tags, an){
  if (!an.active) return 0;
  const tl = (tags || []).map(t => t.toLowerCase()), low = String(text || '').toLowerCase();
  let s = 0;
  for (const [t, w] of an.terms){ if (tl.includes(t)) s += 2 * w; else if (rx(t).test(low)) s += w; }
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
  for (const sec of db.sections){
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
          const hit = s => rx(skillKey(s)).test(an.jd) || an.terms.has(s.toLowerCase());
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
function coverage(view, db){
  const an = view.an;
  if (!an.active) return { pct:0, hit:[], miss:[] };
  const text = viewText(view), tags = new Set();
  for (const r of [...db.items, ...db.bullets]) if (view.selected.has(r.id)) r.tags.forEach(t => tags.add(t.toLowerCase()));
  const hit = [], miss = [];
  for (const k of an.keyTerms) (tags.has(k) || rx(k).test(text) ? hit : miss).push(k);
  return { pct: Math.round(100 * hit.length / Math.max(1, an.keyTerms.length)), hit, miss };
}
/** id -> number of variants whose output includes it. */
function usage(db){
  const m = new Map();
  for (const v of db.variants) for (const id of tailor(db, v).selected) m.set(id, (m.get(id) || 0) + 1);
  return m;
}
