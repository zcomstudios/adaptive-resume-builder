# Adaptive Resume Builder

Single-file, zero-dependency, offline resume builder. Open `index.html` in Chrome/Edge/Firefox. Nothing is uploaded anywhere.

## Concept

Keep one **master template** containing everything you have done. Tag items. For each application, paste the job listing; the engine selects and orders the most relevant content within limits you set, then you export a PDF and save the tailored copy.

## Features

| Area | What it does |
|---|---|
| Modules | Sections of 4 types: `entries` (jobs/projects/education with bullets), `text` (summary variants, one shown), `skills` (groups), `list` (certs/awards). Add, reorder, duplicate, disable. |
| Parameters | `{{key}}` placeholders anywhere (e.g. `{{company}}`, `{{role}}`). Unset ones show red in preview. |
| Tailoring | Paste a job listing. Every item, bullet and summary variant is scored (tag match x2, text match x1, weighted by frequency in the listing). Per-section `Max items`, `Max bullets`, and order (`Keep my order` / `Most relevant first`). `pin` forces inclusion. Matching skills move to the front of their group. |
| Analysis | Keyword coverage %, matched terms, missing terms (click to copy). |
| Design | 3 layouts (classic, compact, two-column modern), fonts, size, spacing, accent color, margins, Letter/A4, page-break guides, live page count, **Fit 1 page** auto-shrink. |
| PDF | **Download PDF** opens the print dialog; choose *Save as PDF*. Output is vector with selectable text (ATS-readable). Filename defaults to `Name - Company Resume`. Highlights and guides are not printed. Ensure *Headers and footers* is off in the dialog. |
| Save / load | Library in browser storage (Save, Ctrl+S, Library tab). **Export JSON** / **Import** for files; *Export library* bundles all templates into one file, importable on another machine. **JSON** tab for bulk editing. |

## Text formatting

`**bold**`, `*italic*`, `{{param}}`. Links in profile: one per line, `label | url`.

## Template format

See `templates/example-software-engineer.json`. Minimal:

```json
{
  "meta": { "name": "Master" },
  "params": [{ "key": "company", "value": "Acme" }, { "key": "role", "value": "Engineer" }],
  "profile": { "name": "Your Name", "title": "{{role}}", "email": "", "phone": "", "location": "", "links": "" },
  "sections": [
    { "title": "Experience", "type": "entries", "maxItems": 0, "maxBullets": 4, "sort": "original",
      "items": [{ "heading": "Engineer", "subheading": "Org", "start": "2020", "end": "Present",
                  "tags": ["backend"], "bullets": [{ "text": "Did X with **Y**", "tags": ["y"] }] }] }
  ],
  "target": { "jobText": "", "keywords": "", "autoTailor": true, "highlight": true },
  "theme": { "layout": "classic", "font": "sans", "size": 10.5, "paper": "letter", "margin": 0.6 }
}
```

Missing fields are filled with defaults on load.

## Tagging tips

- Tag with the vocabulary job listings use (`kubernetes`, `stakeholder management`), not internal jargon.
- Write 2-3 summary variants for different role families; tailoring picks the best one.
- Keep more bullets than you need; set `Max bullets` to cap output.
- The engine only reorders and selects your own content. "Missing" terms are prompts to add truthful content, not to keyword-stuff.

## Notes

- Browser storage is per browser and per file location. Export JSON for backup.
- Page count is an estimate from screen layout; the print preview is authoritative.
