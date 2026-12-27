'use strict';
/* =====================================================================
   Term knowledge: which wordings mean the same thing, and which words are
   filler in a job listing. Pure data and functions; no DOM access.
   ===================================================================== */

/** One line per meaning, wordings separated by "|". The first one names the group.
    Lines with a single wording are phrases worth recognising even when a listing says them once.
    Only true equivalents belong together: related but different skills (java / javascript, sql / postgresql) do not. */
const TERM_GROUPS = `
kubernetes|k8s
amazon web services|aws
google cloud|gcp|google cloud platform
azure|microsoft azure
golang|go
javascript|js
typescript|ts
node.js|nodejs|node js|node
react|react.js|reactjs
vue|vue.js|vuejs
next.js|nextjs
angular|angular.js|angularjs
.net|dotnet
c#|csharp|c sharp
c++|cpp
postgresql|postgres
mongodb|mongo
elasticsearch|elastic search
sql server|mssql|ms sql|microsoft sql server
ruby on rails|rails
ci/cd|cicd|ci cd|continuous integration|continuous delivery|continuous deployment
infrastructure as code|iac
site reliability engineering|sre|site reliability
rest api|restful api|restful|rest
machine learning|ml
artificial intelligence|ai
natural language processing|nlp
large language model|llm
object oriented programming|oop|object oriented
test driven development|tdd
frontend|front end
backend|back end
full stack|fullstack
user interface|ui
user experience|ux
quality assurance|qa
accessibility|a11y
internationalization|i18n
localization|l10n
a/b testing|ab testing|a/b test|ab test|split testing
power bi|powerbi
business intelligence
search engine optimization|seo
search engine marketing|sem
pay per click|ppc
customer relationship management|crm
enterprise resource planning|erp
content management system|cms
key performance indicator|kpi
objectives and key results|okr
return on investment|roi
profit and loss|p&l
software as a service|saas
business to business|b2b
business to consumer|b2c
human resources|hr
project management professional|pmp
certified public accountant|cpa
electronic health record|ehr
electronic medical record|emr
registered nurse|rn
basic life support|bls
advanced cardiac life support|acls
intensive care unit|icu
microsoft office|ms office
excel|microsoft excel|ms excel
cross functional|crossfunctional
ecommerce|e commerce
distributed systems
design system
system design
operating system
data analysis
data science
data engineering
deep learning
computer science
computer vision
web services
version control
incident response
project management
program management
product management
people management
change management
risk management
account management
stakeholder management
supply chain
customer service
customer support
customer success
technical support
business development
financial analysis
paid social
social media
content strategy
google analytics
google ads
patient care
vital signs
care plan
electro-mechanical|electromechanical
assembly|assemble|assembled|assembling
fabrication|fabricate|fabricated|fabricating
installation|install|installed|installing
soldering|solder|soldered
crimping|crimp|crimped
calibration|calibrate|calibrated|calibrating
troubleshooting|troubleshoot|troubleshot|trouble shooting
commissioning|commissioned
wire harness|wiring harness
cable assembly
wiring diagram
schematic|electrical schematic|schematic diagram|wiring schematic
engineering drawing|technical drawing|mechanical drawing|assembly drawing|assembly print|blueprint
work instructions
bill of materials|bills of materials|bom
material requirements planning|materials requirements planning|mrp
root cause analysis|root cause|rca
corrective action
preventive maintenance|preventative maintenance
equipment maintenance
field service
functional testing|functional test
system integration|systems integration
new product introduction|npi
continuous improvement
process improvement
lean manufacturing
quality control|qc
standard operating procedure|sop
printed circuit board|pcb
programmable logic controller|plc
computer numerical control|cnc
surface mount technology|surface mount|smt
electrostatic discharge|esd
vacuum system
`.trim().split('\n').map(l => l.split('|'));

/** Longer names first, so "cable assembly" is found before "assembly". */
const SCAN_ORDER = [...TERM_GROUPS].sort((a, b) => b[0].split(/[\s-]/).length - a[0].split(/[\s-]/).length);

/** Wordings that are also ordinary English. They count only when capitalised like the skill,
    or, for LISTABLE ones, when written as an entry of a list ("python, go, java"). */
const AMBIGUOUS = { go:/^(Go|GO)$/, node:/^(Node|NODE)$/, rest:/^REST$/, hr:/^HR$/, sem:/^SEM$/, ml:/^ML$/ };
const LISTABLE = new Set(['go', 'node']);

/** Skipped everywhere, and never part of a phrase. */
const STOP_WORDS = new Set(`a about above across after again against all along already also always am among an and any anyone are around as at away be because been
before being below best better between beyond both but by can cannot could did do does doing down during each either else enough etc even ever every everyone everything
few first for from further had has have having he her here hers him his how however if in instead into is it its itself just least less let like many may me might more most
much must my near never next no non none nor not nothing now of off often on once one only onto or other others our ours out over own per rather same several she should
since so some someone something soon still such than that the their theirs them themselves then there these they thing things this those three through throughout to today
together too toward towards two under until up upon us very via was we were what whatever when where whether which while who whom whose why will with within without would
yet you your yours yourself ll re ve e.g i.e e.g. i.e. vs plus
able accordance according accordingly additional additionally amazing applicable applicant applicants appropriate approximately available awesome based basic benefits big bonus
bright candidate candidates career careers certain clear clearly closely collaborative color comfortable commensurate committed common compassion compassionate competitive complex comprehensive
consistent consistently creative critical critically current currently curious daily day days deep deeply demonstrated dental dependable desirable desired detail detailed detail-oriented diligent direct directly
disability diverse driven dynamic eager easy effective effectively efficient efficiently eligible employee employees employer employment energetic entire equal equivalent especially essential
evenings excellent exceptional exciting existing expert extensive extensively familiar familiarity fast fast-moving fast-paced favorite flexible fluent focused former friendly full full-time fun fundamental
gender general genuine genuinely good great greater growing hand hands hands-on hard hard-working heavily high high-quality higher highly holidays honest hybrid ideal ideally ill immediate immediately important
incredible independent independently individual individuals initial inclusive innovative insurance interested internal intellectual interpersonal key kind large larger latest long long-term major main maximum meaningful medical minimum modern
moving multiple mutual national necessary new nice nice-to-have night nights must-have office ongoing onsite on-site open optional organized origin original outstanding overall paced paid part part-time particular
passion passionate perks personal physical plenty positive possible potential powerful practical preferable preferably preferred primary prior proactive productive proficiency proficient proud proven quick quickly race
real recent regular regularly related relevant reliable reliably religion remote reputable required requisite respectful responsible right robust safe salary scalable seasoned self-motivated self-starter senior serious sexual shared short
significant similar simple simply single skilled small smart smooth solid special specific status strategic strong strongly successful successfully sufficient suitable superior supportive talented
thoughtful timely top total tough track traditional truly trusted typical typically ultimately unique useful usual vacation valid valuable variety various veteran vibrant vision weekend weekends weekly well whole wide willing willingness wonderful
world world-class worldwide year years yearly
a.m am pm p.m monthly annual annually quarterly hour hours hourly week weeks month months minute minutes time times junior jr sr mid mid-level entry-level inc llc ltd corp usd ago last min max limited verbal clean upkeep high-tech subsidiary supervision nasdaq nyse
401k espp pto fsa hsa bonuses profit-sharing coverage match ged diploma
manufactures manufactured scientific ultra-low preventive corrective
january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday`.split(/\s+/));

/** Verbs listings use around the real skill. All regular endings are covered (build, builds, building). */
const STOP_VERBS = `accelerate accept accommodate accomplish achieve act adapt add address adhere administer advance advise align allow answer anticipate appear apply appreciate approach arrange ask assess assign assist assure
attend balance become begin believe belong benefit bring broaden build built care carry celebrate challenge champion change check choose collaborate combine come commit communicate complete comply conduct connect consider consult consume
continue contribute convert coordinate cover craft create cultivate decide dedicate define deliver demonstrate depend describe deserve determine develop devise direct discover discuss display document drive earn educate elevate embrace empower
enable encourage engage enhance enjoy ensure establish evaluate evolve examine exceed excite execute exercise exhibit expand expect experience explain explore expose express extend facilitate feel find follow form foster
fulfill gain gather get give given grow guide handle happen help hire hold host identify illustrate impact implement improve include incorporate increase influence inform initiate innovate inspire integrate interact interpret introduce invest
investigate invite involve iterate join judge keep know known launch lead learn leave leverage listen live look love made maintain make manage maximize measure meet minimize modify monitor motivate move navigate need obtain offer
operate optimize orchestrate organize oversee own participate partner perform pioneer plan play possess prefer prepare present prioritize proceed process produce promote propose provide publish pursue push put raise reach read receive recognize
recommend reduce refine reflect relate rely remain report represent require research resolve respect respond review reward run said say scale see seek seen select serve set shape share ship show simplify solve spend stand start stay
strengthen strive structure submit succeed suggest supervise support surround sustain tackle take taken target tell thrive touch transform translate travel treat troubleshoot try turn understand understood undertake update uphold use utilize value
vary view visit want welcome win wish wonder work write written`.split(/\s+/);

/** Too vague alone, but meaningful inside a repeated phrase ("payment systems"). */
const WEAK_NOUNS = new Set(`ability academic access account accountability action activity advancement agency agreement analysis analyst application area aspect associate associates asset assistance assignment attention attitude audience availability bachelor bachelor's background backgrounds
base basis belief budget building business capability capacity case category cause center certification citizenship city class client code collaboration colleague college command commitment communication communications community
company compensation competency component components concept concern condition consideration contact content context contract control coordinator corporate cost country county course credential criteria culture customer customers cycle data date deadline deal decision
degree deliverable delivery demand department depth description design desire developer development device difference direction director discipline diploma diversity division domain duty education effectiveness efficiency effort emphasis end engineer engineering enterprise enthusiasm
environment equipment equity event evidence example excellence execution executive expectation expertise exposure eye face fact family feature feedback field finding findings firm fit flow focus food foundation framework function functional future game goal group growth
habit head health home idea identity implementation improvement industry information infrastructure initiative innovation input insight instruction integration integrity interest interface issue item job journey knowledge language law layer leader learner level
license life lifecycle line link list listing location logic loss lot maintenance majority management manager manner market master master's material matter member mentality methodology method metric mind mindset mission model module motivation movement
network number objective operation operations opportunity option order organization orientation outcome output overview ownership package page paper parent partner partnership path pay people performance period person personnel perspective phase phone piece pipeline place plan
planning platform point policy portfolio position posting power practice presentation presence principle priority problem problem-solving procedure process processes product production profession professional professionals proficiency program progress project proposal protocol
purpose qualification quality query question range rate reason record reference region regulation relation relationship report request requirement resource response responsibility result results role room rule sample scale schedule school science scope sector
self sense series service session setting shift site situation size skill software solution source space specialist speed staff stage stakeholder standard state step story strategy strength structure student study style subject success summary system
talent task team teammate teamwork tech technical technique technology term test thinking thought title tool topic tracking training transformation trend trust type understanding unit university user vendor version visibility volume way web website workflow workforce workload workplace workspace writing`.split(/\s+/));

const inflect = v => {
  const e = v.endsWith('e') ? v.slice(0, -1) : v, y = /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'i' : null;
  const dbl = /[^aeiou][aeiou][bdgklmnprt]$/.test(v) ? v + v.at(-1) : null;
  return [v, v + 's', y ? y + 'es' : v + 'es', y ? y + 'ed' : e + 'ed', e + 'ing', ...(dbl ? [dbl + 'ed', dbl + 'ing'] : [])];
};
const VERB_FORMS = new Set(STOP_VERBS.flatMap(inflect));

/** Singular form of a word; leaves short words and endings such as -ss, -us, -sis alone. */
const singular = w => /sses$/.test(w) ? w.slice(0, -2)
  : /^[a-z]{2,}ies$/.test(w) && w.length > 4 ? w.slice(0, -3) + 'y'
  : /[a-z]{2}s$/.test(w) && w.length > 3 && !/(ss|us|sis|js|aws|ios|sas|saas|bls|acls|cms)$/.test(w) ? w.slice(0, -1) : w;
/** Lower case, hyphens as spaces, last word singular. */
const foldTerm = t => {
  const words = String(t).toLowerCase().replace(/\u2019/g, "'").trim().split(/[\s-]+/).filter(Boolean);
  if (words.length) words.push(singular(words.pop()));
  return words.join(' ');
};
const GROUP_OF = new Map(TERM_GROUPS.flatMap(g => g.map(f => [foldTerm(f), g])));
/** Same key = same meaning ("K8s" and "kubernetes", "REST APIs" and "rest api"). */
const termKey = t => { const f = foldTerm(t), g = GROUP_OF.get(f); return g ? foldTerm(g[0]) : f; };

const formPattern = f => {
  const words = foldTerm(f).split(' '), last = words.pop();
  const tail = /[^aeiou]y$/.test(last) && last.length > 3 ? escRx(last.slice(0, -1)) + '(?:y|ies)'
    : /ss$/.test(last) ? last + '(?:es)?' : escRx(last) + (/[a-z&]{2}$/.test(last) && !/(s|js)$/.test(last) ? 's?' : '');
  // "js" must not match inside "node.js"
  return (/^(js|ts)$/.test(f) ? '(?<!\\.)' : '') + [...words.map(escRx), tail].join('[\\s-]+');
};
const patternCache = new Map();
/** Regex source for every wording of a term (whole words; respects c++, c#, node.js). */
function termPattern(term){
  let p = patternCache.get(term);
  if (p === undefined){
    const forms = [...new Set([foldTerm(term), ...(GROUP_OF.get(foldTerm(term)) || [])])].filter(Boolean).sort((a, b) => b.length - a.length);
    p = forms.length ? '(?<![a-z0-9])(?:' + forms.map(formPattern).join('|') + ')(?![a-z0-9+#])' : '(?!)';
    patternCache.set(term, p);
  }
  return p;
}
/** False when an ambiguous wording is used as plain English ("go above and beyond"). */
function isTermUse(text, at, word){
  const cased = AMBIGUOUS[word.toLowerCase()];
  if (!cased) return true;
  const before = text.slice(0, at), after = text.slice(at + word.length);
  if (/^[\s-]+(to|above|beyond|through|over|the extra|live)\b/i.test(after)) return false;
  return cased.test(word) || LISTABLE.has(word.toLowerCase()) && /(^|[,;/(|\u2022\n])\s*$/.test(before);
}
const termRxCache = new Map();
/** Every use of a term, in any equivalent wording: [{ index, text }]. */
function findTerm(text, term){
  const s = String(text ?? '');
  let r = termRxCache.get(term);
  if (!r) termRxCache.set(term, r = new RegExp(termPattern(term), 'gi'));
  return [...s.matchAll(r)].filter(m => isTermUse(s, m.index, m[0])).map(m => ({ index:m.index, text:m[0] }));
}
const hasTerm = (text, term) => findTerm(text, term).length > 0;

const NUMBERISH = /^[$\d.,\-/+%]+(k|m|b|x|st|nd|rd|th)?\+?$/;
/** Ambiguous wordings are filler here: their real uses are found by findTerm first. */
const isStopWord = w => w.length < 2 || w in AMBIGUOUS || NUMBERISH.test(w) || STOP_WORDS.has(w) || VERB_FORMS.has(w) || /'(re|ll|ve|d|t|m)$/.test(w);
const isWeakWord = w => WEAK_NOUNS.has(w) || WEAK_NOUNS.has(singular(w));

const META_LINE = /^\W*(company|employer|location|address|hours|schedule|shift|job type|employment type|pay|pay type|pay range|salary|salary range|compensation|wage|last updated|posted|date posted|job id|req(uisition)? id)\s*:/i;
const PERKS_HEADING = /^\W*(compensation|(our |employee )?benefits|perks|pay (and|&)|total rewards|what we offer|why (join|work)|equal (employment )?opportunity|eeo)\b/i;
const WORK_HEADING = /^\W*(about|what you|who you|your|the role|job|position|role|key|responsibilit|dut(y|ies)|requirement|(\w+ )?qualification|(\w+ )?(experience|skills)|minimum|preferred|required|must|nice)/i;
/** The parts of a listing that describe the work: no header fields, no pay and benefits section, no employer or place names. */
function workText(jd, company = ''){
  const names = [company], keep = [];
  let perks = false;
  for (const line of String(jd).split(/\r?\n/)){
    const m = line.length < 200 && line.match(META_LINE);     // longer: a listing pasted without line breaks
    if (m){
      if (/^(company|employer|location)$/i.test(m[1])) names.push(line.slice(m[0].length));
      continue;
    }
    const heading = line.trim().length < 60 && !/^\s*[*\u2022\-]|[.;,]\s*$/.test(line);
    if (heading && keep.some(l => l.trim()) && PERKS_HEADING.test(line)) perks = true;
    else if (heading && perks && WORK_HEADING.test(line)) perks = false;
    if (!perks) keep.push(line);
  }
  let text = keep.join('\n');
  const parts = names.flatMap(n => n.split(/[,/()|]/)).map(n => n.replace(/\b(inc|llc|ltd|corp)\b\.?/gi, '').trim()).filter(n => /^[A-Z].+/.test(n));
  for (const n of parts.sort((a, b) => b.length - a.length)) text = text.replace(new RegExp('(?<![A-Za-z0-9])' + escRx(n) + '(-based)?(?![A-Za-z0-9])', 'g'), '|');
  return text;
}
