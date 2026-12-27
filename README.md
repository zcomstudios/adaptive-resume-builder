# Adaptive Resume Builder

Offline resume builder with one content database at its core. Tailor it to each job listing, export PDFs, and track applications. No server, no build step, no dependencies. Open `index.html` in Chrome, Edge or Firefox. Nothing leaves your browser.

## Concepts

| Concept | What it is |
|---|---|
| **Master content** | Every section, item (job, project, degree, skill group, summary version, cert) and bullet, stored once with tags. The single source of truth. |
| **Variant** | A tailored resume: target job, parameters, section order and limits, per-item `auto` / `pin` / `off`, optional variant-specific wording, design. Variants *reference* content by id; they never copy it. Edit a bullet once and every variant updates. |
| **Snapshot** | A frozen, read-only copy of a variant exactly as rendered. Later edits never change it. Re-printable as PDF. |
| **Application** | A tracker row: company, role, status history, dates, next action, notes, the job listing text, the variant used and the snapshot actually sent. |

Data model (see `js/model.js`):

```
db
├─ profile, params[]                      defaults for {{placeholders}}
├─ sections[] ─< items[] ─< bullets[]     master content (tags on items and bullets)
├─ variants[]                             { target, params, theme, sections{limits}, order[], state{id: pin|off}, overrides{id: text} }
├─ snapshots[]                            { variantId, html, page settings, text, job listing }
└─ applications[]                         { status, history[], variantId, snapshotId, jobText, ... }
```

## Views

- **Resume**: editor plus live page preview for the selected variant.
  - *Content*: master text and tags. Per-variant controls: `auto/pin/off` per item/bullet, section on/off, section order, max items, max bullets, item order. The arrows on a section move it in this variant only; **Use shared order** undoes that, **Make this the shared order** applies it to every variant without an order of its own. **variant wording** gives a bullet or summary different text in this variant only.
  - *Target job*: role, company, listing text, extra keywords. Keyword coverage with matched and missing terms.
  - *Design*: layout (classic / compact / two-column), font, size, spacing, accent, margins, Letter/A4. **Fit 1 page** shrinks spacing, size and margins step by step until the resume fits.
  - *Variants*: create, duplicate, rename, delete. Snapshots of the current variant.
- **Data**: spreadsheet-style tables of bullets, items and tags.
  - Inline editing, filters (untagged, unused, archived, has variant wording), sortable columns.
  - Relevance score against the current variant's listing; "Used" counts how many variants include each record.
  - Bulk add/remove tags, set state, archive, delete. Rename or merge tags.
  - CSV export/import.
- **Applications**: stats (sent, active, response rate, interviews, offers, follow-ups due), status filters, inline status changes with history, edit dialog. **Mark applied** (Resume toolbar) snapshots the current variant and creates the application in one step.
- **Settings**: storage info, linked file, backup/restore, CSV, raw JSON, reset.

## Tailoring rules

1. Eligible: `pin`, or `auto` and not archived. `off` never shows.
2. Score = sum over listing terms: tag match = 2 x weight, text match = 1 x weight. Weight grows with frequency in the listing; your extra keywords weigh most.
3. Per section: pinned first, then best score (when auto-tailor is on), cut to *Max items*. Bullets the same, cut to *Max bullets*. Output keeps your order unless the section is set to "Best match first".
4. Text sections (summary) show exactly one version: pinned, else best match, else first.
5. Within skill groups, skills the listing mentions move to the front.
6. Equivalent wordings match (`k8s` = `Kubernetes`, `Postgres` = `PostgreSQL`, plurals, hyphens). Coverage shows *(you wrote ...)* when your wording differs from the listing's, because some screening software only matches exact wording.
7. Filler words (`build`, `systems`, `reliable`) are left out of the key terms, unless they are one of your own tags, skills or extra keywords. So are the employer's name and location, pay lines and the benefits section, when the listing labels them. The word lists are in `js/terms.js`.

## Storage

- Primary: IndexedDB in this browser, per page address (e.g. a `file://` path). Autosaves.
- **Linked file** (Chrome/Edge): Settings, then *Save database to a new file*. Every save also writes that JSON file. Put it in a synced or git-tracked folder for backup and multi-device use. After a browser restart, click *reconnect file* in the toolbar to grant permission again.
- **Export database (JSON)** for manual backups. Import restores it.
- Two tabs open: the other tab shows a banner after a save; reload it before editing there.

## Spreadsheet editing (CSV)

Export bullets or items, edit text or tags in Excel / Google Sheets, then import. Rows match by `id`. A row with an empty `id` and a valid `itemId` (bullets) or `sectionId` (items) creates a new record. Applications export to CSV too.

## Upgrading from v1 (single-template version)

Automatic on first load: data in the v1 browser storage (`rb.current` + saved library) becomes one content database with one variant per saved template. Content is merged by id; where a saved copy had different wording for the same bullet, that wording becomes a variant override; where it had a different section order, the variant keeps that order. v1 template JSON files (e.g. `templates/example-software-engineer.json`) and `resume-library.json` bundles can also be imported from Settings.

## Text formatting

`**bold**`, `*italic*`, `{{param}}`. Profile links: one per line, `label | url`.

## PDF tips

**Download PDF** opens the print dialog; choose *Save as PDF* and turn off *Headers and footers*. Output is vector text (ATS-readable). Highlights and page guides are not printed. The on-screen page count is an estimate; the print preview is authoritative.

## Project layout

```
index.html          shell; loads the scripts below in order
app.css             UI and resume page styles (incl. print)
js/util.js          helpers, CSV, DOM builder
js/terms.js         equivalent wordings, filler words, term matching
js/model.js         schema, normalisation, v1 import/migration, mutations, tags, tracker stats, CSV mapping
js/engine.js        listing analysis, scoring, selection (tailor), coverage, usage
js/render.js        resume HTML renderer (pure)
js/example.js       built-in example data
js/store.js         IndexedDB, linked file, autosave, multi-tab notice
js/widgets.js       editor widgets
js/ui-*.js          resume, data, applications, settings views
js/main.js          app state, change pipeline, startup
tests/core.test.js  unit tests for model/engine/renderer (node --test)
tests/e2e/smoke.cjs browser smoke test (Playwright, optional)
```

Plain classic scripts (not ES modules) so the app runs straight from `file://`.

## Tests

```bash
npm test                      # unit tests, Node 18+
node tests/e2e/smoke.cjs      # needs: npm i -D playwright && npx playwright install chromium
```
