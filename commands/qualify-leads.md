---
description: Score every lead's fit_score against the active ICP and re-sort the spreadsheet
argument-hint: "[--icp=<slug>] [--threshold=<int>] [--dry-run]"
---

# /qualify-leads

Walks `data/leads.csv`, computes `fit_score` for every row using the active ICP's scoring rubric, re-sorts the spreadsheet by score (desc), and reports the funnel shape.

**Read `CLAUDE.md` first.** Load:

- `icp-management` — the 6-component scoring rubric in §"Scoring rubric" is authoritative
- `xlsx-output` — for post-write regen

## Arguments

- `--icp=<slug>` — score against a specific ICP instead of the active one (does not change `_active.txt`)
- `--threshold=<int>` — surface rows below this score as candidates for removal (default 30)
- `--dry-run` — compute and report; don't write back

## Run sequence

### Step 1 — Read context

1. Resolve ICP: `--icp=<slug>` or `data/icps/_active.txt` → slug → JSON. If neither exists, stop with "run `/icp new` first".
2. Read `data/leads.csv`. If empty, stop with "no leads to score — run `/find-clients` first".

### Step 2 — Score each row

For every row, compute `fit_score` per `icp-management` §"Scoring rubric":

| Component | Max | Rule |
|---|---|---|
| Industry match | 30 | +30 if `target_industry` ⊃ row's industry/description; +10 if adjacent |
| Size match | 20 | +20 exact `target_size` match; +10 one bucket off |
| Geography match | 10 | +10 if row's `country` ∈ `target_geography`; 0 otherwise |
| Buying signals | 30 | +10 per ICP `buying_signal` observed in `fit_notes`/`description`/`notes`, cap 30 |
| Exclusion signals | -40 | -20 per ICP `exclusion_signal` observed, no floor |
| Value-prop relevance | 10 | +10 if at least one value prop addresses a pain visible in `fit_notes` |

**Clamp final to `[0, 100]`.** Sum, clamp, store.

**Signal matching:** case-insensitive substring or close synonym match. For "hiring frontend engineers", any of `hiring frontend`, `frontend engineer`, `hire react`, `frontend role` in the searched fields counts.

### Step 3 — Sort and write back (skip if `--dry-run`)

1. Sort rows by `fit_score` desc, then by `last_enriched_at` desc (most recently enriched as tiebreaker per `icp-management` §"Scoring rubric").
2. **Re-assign `id`s? No.** `id` is stable across the lead's lifetime (CLAUDE.md §2). Keep ids as-is — only row order in the CSV changes.
3. Atomic write `data/leads.csv` (temp + rename).
4. Regenerate `data/leads.xlsx` (best-effort).

### Step 4 — Report

```
Qualified: 47 rows against ICP 'react-saas' (Early-stage SaaS needing React work)

Score distribution:
  90-100:   3 rows  (perfect-fit shortlist)
  70-89:   12 rows  (warm prospects — prioritize outreach)
  50-69:   18 rows  (decent fit, needs more enrichment)
  30-49:    9 rows  (low signal — consider deprioritizing)
  0-29:     5 rows  ⚠ below --threshold=30; consider `/dedupe-leads` or manual review

Top 5 by fit:
  1. (95) Acme Inc        — Hiring 2 FE, $3.2M seed Feb 2026, Next.js on Pages Router
  2. (92) Beta Co         — Launched on PH last week, no design system
  3. (88) Gamma Labs      — Rebranded Mar 2026, hiring frontend lead
  4. (85) Delta Software  — App Router migration mentioned in job posting
  5. (82) Epsilon HQ      — Series A Feb 2026, React shop

Funnel shape (status × score):
  status     0-29  30-49  50-69  70-89  90+
  new          2      4     10     8     2
  enriched     2      3      6     3     1
  drafted      1      2      2     1     0
  sent         0      0      0     0     0

Next: focus outreach on the 15 rows scoring ≥70.
Consider /dedupe-leads to clean the 5 rows below 30.
```

If `--dry-run`, prepend `[dry-run]` to the header and skip the "Next" line.

## Hard rules

- **`id` is stable.** Sorting changes row order, not ids. Other commands reference rows by `id` — never reassign.
- **Always compute every row.** Don't skip rows that already have a score; ICP scoring is meant to be re-runnable as the ICP evolves.
- **Clamp to `[0, 100]`** before writing — never store negative scores even though the math can go below zero.
- **Atomic CSV write.** Regenerate xlsx best-effort.
