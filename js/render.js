'use strict';
/* =====================================================================
   Resume renderer: (db, variant, view) -> HTML string + page settings.
   Pure string output so snapshots can store it verbatim.
   ===================================================================== */
const FONTS = {
  sans:'"Helvetica Neue",Helvetica,Arial,sans-serif',
  system:'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  serif:'Georgia,"Times New Roman",serif',
  garamond:'"EB Garamond",Garamond,"Palatino Linotype",Palatino,"Times New Roman",serif',
  humanist:'Calibri,Candara,"Segoe UI",Optima,Arial,sans-serif'
};
const DENSITY = { tight:{ lh:1.2, gap:.6 }, compact:{ lh:1.27, gap:.75 }, normal:{ lh:1.35, gap:.95 }, airy:{ lh:1.5, gap:1.25 } };
const PAPER = { letter:{ w:8.5, h:11, css:'letter' }, a4:{ w:8.27, h:11.69, css:'A4' } };

/** Marks listing terms, in any equivalent wording, inside already escaped text. */
function highlighter(an){
  if (!an || !an.active) return null;
  const terms = [...an.terms].filter(([, w]) => w >= 1).map(([t]) => t).sort((a, b) => b.length - a.length);
  if (!terms.length) return null;
  const re = new RegExp('(?<![&#;])(?:' + terms.map(t => termPattern(t).replace(/&/g, '&amp;')).join('|') + ')', 'gi');
  return html => html.replace(re, (m, at) => isTermUse(html, at, m) ? '<mark>' + m + '</mark>' : m);
}
/** text -> safe HTML: {{params}}, keyword highlight, **bold**, *italic*. Unset params are flagged. */
function makeFormatter(params, hl){
  return raw => {
    const missing = [];
    let t = String(raw ?? '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) =>
      params[k] != null && params[k] !== '' ? params[k] : '\u0001' + (missing.push(k) - 1) + '\u0002');
    t = esc(t);
    if (hl) t = hl(t);
    t = t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>');
    return t.replace(/\u0001(\d+)\u0002/g, (m, i) => `<span class="missing">{{${esc(missing[+i])}}}</span>`);
  };
}
function renderResume(db, v, view, opts = {}){
  const th = v.theme, p = db.profile;
  const fmt = makeFormatter(resolveParams(db, v), opts.highlight !== false && v.target.highlight ? highlighter(view.an) : null);
  const paper = PAPER[th.paper] || PAPER.letter, dn = DENSITY[th.density] || DENSITY.normal;

  const contact = () => {
    const parts = [];
    if (p.email) parts.push(`<a href="mailto:${esc(p.email)}">${fmt(p.email)}</a>`);
    if (p.phone) parts.push(fmt(p.phone));
    if (p.location) parts.push(fmt(p.location));
    for (const line of String(p.links || '').split('\n').map(s => s.trim()).filter(Boolean)){
      const [label, url] = line.split('|').map(s => s.trim());
      const raw = url || label;
      const href = /^(https?:|mailto:)/i.test(raw) ? raw : 'https://' + raw.replace(/^[a-z][\w+.-]*:/i, '');
      parts.push(`<a href="${esc(href)}">${fmt(label)}</a>`);
    }
    return `<div class="r-contact">${parts.map(x => `<span>${x}</span>`).join('')}</div>`;
  };
  const section = o => {
    const { sec } = o; let body;
    if (sec.type === 'entries'){
      body = o.items.map(({ it, bullets }) => {
        const dates = [it.start, it.end].filter(Boolean).map(fmt).join(' \u2013 ');
        const sub = it.subheading || it.location;
        return `<div class="r-entry"><div class="r-row"><span class="r-h">${fmt(it.heading)}</span><span class="r-d">${dates}</span></div>`
          + (sub ? `<div class="r-row r-sub"><span>${fmt(it.subheading)}</span><span>${fmt(it.location)}</span></div>` : '')
          + (bullets.length ? `<ul>${bullets.map(b => `<li>${fmt(b.text)}</li>`).join('')}</ul>` : '') + '</div>';
      }).join('');
    } else if (sec.type === 'skills'){
      body = `<div class="r-skills">${o.items.map(({ it, skills }) => `<div>${it.label ? `<b>${fmt(it.label)}:</b> ` : ''}${skills.map(fmt).join(', ')}</div>`).join('')}</div>`;
    } else if (sec.type === 'list'){
      body = `<ul class="r-list">${o.items.map(i => `<li>${fmt(i.text)}</li>`).join('')}</ul>`;
    } else body = o.items.map(i => `<p>${fmt(i.text)}</p>`).join('');
    return `<section class="r-sec">${sec.title ? `<h2>${fmt(sec.title)}</h2>` : ''}${body}</section>`;
  };

  const head = `<header class="r-head"><h1 class="r-name">${fmt(p.name)}</h1>${p.title ? `<div class="r-title">${fmt(p.title)}</div>` : ''}${th.layout === 'modern' ? '' : contact()}</header>`;
  let html;
  if (th.layout === 'modern'){
    const side = view.sections.filter(o => o.sec.placement === 'side'), main = view.sections.filter(o => o.sec.placement !== 'side');
    html = head + `<div class="r-cols"><div class="r-side"><section class="r-sec">${contact()}</section>${side.map(section).join('')}</div><div class="r-main">${main.map(section).join('')}</div></div>`;
  } else html = head + view.sections.map(section).join('');

  return {
    html,
    pageClass: 'L-' + th.layout,
    pageVars: { '--accent':th.accent, '--fs':th.size + 'pt', '--lh':String(dn.lh), '--gap':dn.gap + 'em', '--font':FONTS[th.font] || FONTS.sans,
      '--m':th.margin + 'in', '--pw':paper.w + 'in', '--ph':paper.h + 'in' },
    pageCss: `@page{size:${paper.css};margin:${th.margin}in}`,
    paper, margin:th.margin
  };
}
function pdfTitle(db, v){
  const company = resolveParams(db, v).company;
  return [db.profile.name || 'Resume', company].filter(Boolean).join(' - ') + ' Resume';
}
