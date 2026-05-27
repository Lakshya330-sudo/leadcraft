---
description: Import an external CSV or XLSX into data/leads.csv, dedupe on domain
argument-hint: "<path-to-file> [--icp=<slug>] [--dry-run]"
---

# /import-leads

Bring an external lead list (from another tool, a previous engagement, a manual spreadsheet) into the plugin's canonical store. Handles column mapping, normalization, and dedup against existing rows.

**Read `CLAUDE.md` first.** Load:

- `xlsx-output` — for the xlsx→CSV conversion (reverse direction in §"Reverse direction")
- `lead-enrichment` — domain normalization rules (§4 / §7)

## Arguments

- `<path-to-file>` (required) — `.csv` or `.xlsx`
- `--icp=<slug>` — tag imported rows with this ICP. Default: active ICP.
- `--dry-run` — show what would happen; don't write.

## Run sequence

### Step 1 — Read the file

1. Verify `<path>` exists. If not, stop.
2. If `.xlsx`, convert to CSV via `xlsx-output` §"Reverse direction" tier ladder. If all tiers fail, stop and ask the user to save-as CSV in Excel.
3. Parse the CSV. Detect the header row (first row with non-empty cells).

### Step 2 — Map columns

Show the input header alongside the canonical schema from CLAUDE.md §2:

```
Canonical:        company, domain, country, size_hint, contact_page_url, description, ...
Found in import:  Company Name, Website, Country, ...

Mapping (auto-detected):
  Company Name           → company
  Website                → domain  (will normalize)
  Country                → country
  <not in import>        → size_hint
  <not in import>        → contact_page_url
  Description            → description
  Email                  → decision_maker_email
  Contact Person         → decision_maker_name
  Title                  → decision_maker_title
  <not in import>        → fit_notes
  Source                 → source_url
```

For any ambiguous column, use `AskUserQuestion` to confirm:

```
Header: "Map column"
Question: "Found column 'Lead Stage' in import. Map to which canonical field?"
Options:
  - status (Recommended — values look like funnel states)
  - notes
  - Skip this column
```

**Required columns in the import:** at least `company` and `domain` (or something that maps to them). If both are missing, stop with an error listing the headers found.

### Step 3 — Normalize each row

For each row in the import:

1. **Domain:** lowercase, strip protocol (`https?://`), strip `www.`, strip trailing slash and path.
2. **Country:** uppercase if 2 chars (ISO-2), else leave as free text.
3. **Size:** if the import has a numeric size, bucket it (`1`→`solo`, `2-10`→`2-10`, `11-50`→`11-50`, etc.). If unrecognized, set `unknown`.
4. **Status:** map common variants (`active`/`open`/`prospect` → `new`; `engaged`/`replying` → `replied`). On miss, default `new`.
5. **Email:** lowercase, strip surrounding whitespace.
6. **`fit_score`:** leave empty unless the import has a numeric column (then clamp to `[0, 100]`).
7. **Dates:** parse to `YYYY-MM-DD` if recognizable; else empty.

### Step 4 — Dedupe against existing leads.csv

1. Load existing `data/leads.csv` rows. Build a set of normalized domains.
2. For each import row:
   - If its normalized domain already exists → **skip** (count as "dupe").
   - If domain is empty/malformed → **skip** (count as "malformed").
   - Otherwise → **accept** and assign `next_id = max(existing id) + 1` (incrementing).

### Step 5 — Set tracked metadata

For each accepted row:

- `icp_slug` = `--icp=<slug>` or active ICP slug.
- `status` = mapped status (default `new`).
- `last_enriched_at`, `last_contacted_at` = empty unless the import provided them.
- `notes` = append `imported from <basename of source file> on <today>`.

### Step 6 — Write back (skip if `--dry-run`)

1. Append accepted rows to `data/leads.csv` (atomic temp + rename).
2. Regenerate `data/leads.xlsx`.
3. Do **not** touch `outreach.json` — imported leads have no event history.

### Step 7 — Report

```
Import: clients-q1-2026.xlsx  →  data/leads.csv
  Detected:  87 rows
  Imported:  62 ✅
  Skipped:   18 (duplicate domain — already in leads.csv)
  Skipped:    7 (malformed: empty or invalid domain)

Imported with ICP 'react-saas'. New row ids: 48 – 109.

Suggested next steps:
  /qualify-leads               → score the new rows against active ICP
  /enrich-lead 48              → spot-check the first imported row
  /dedupe-leads --by=email     → catch any cross-source dupes by email
```

If `--dry-run`, prepend `[dry-run]` and don't write.

## Hard rules

- **Normalize domain before dedup.** `Acme.com`, `https://acme.com/`, `www.acme.com` all collapse.
- **Skip, don't error** on malformed rows — count them and report. One bad row shouldn't kill an 80-row import.
- **`id` continues from existing max.** Never reuse ids; never reset.
- **Always tag `icp_slug`** so qualifying later works correctly.
- **Atomic write.** xlsx best-effort.
- **Never touch outreach.json** on import — these are fresh leads.
