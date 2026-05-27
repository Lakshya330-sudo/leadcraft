---
description: Discover prospective clients matching your active ICP and write them to data/leads.csv
argument-hint: "[--n=25] [--icp=<slug>] [--quick]"
---

# /find-clients

**Read `CLAUDE.md` at the project root first** — it defines the column schema, source policy, and the "never fabricate" rule. Then load these skills:

- `lead-discovery` — query construction, source ranking, per-page parsing rules
- `xlsx-output` — for the post-write xlsx regeneration

## Arguments

Parse `$ARGUMENTS`:

- `--n=<int>` — how many leads to add (default `25`, cap from `data/config.json` `max_leads_per_run`, hard cap 100)
- `--icp=<slug>` — override active ICP for this run only (does not change `_active.txt`)
- `--quick` — skip the confirmation step; use ICP as-is, generate 6 queries, run

## Run sequence

### Step 1 — Resolve ICP

1. If `--icp=<slug>` provided, read `data/icps/<slug>.json`. Else read `data/icps/_active.txt` → slug → JSON.
2. If neither exists or the file is missing → tell the user to run `/icp new` first. Stop.

### Step 2 — Confirm scope (skip if `--quick`)

Ask **one** `AskUserQuestion` with these options (use the ICP's geography list as the default selection):

```
Question: "About to search for ~25 leads matching ICP '<name>'. Any constraints to tighten this run?"
Options:
  - Use ICP as-is (Recommended)
  - Narrow geography  → ask follow-up
  - Narrow industry   → ask follow-up
  - Narrow company size → ask follow-up
```

If the user picks "Use ICP as-is" or `--quick` was passed, proceed immediately. Otherwise ask the one follow-up they selected.

### Step 3 — Generate queries

Using the `lead-discovery` skill's "Query Construction" section, build **6 queries**:

- 3 buying-signal queries (rotate which signals from the ICP you target)
- 2 directory queries (Crunchbase/Wellfound/ProductHunt depending on industry)
- 1 long-tail query that combines `service_offered` with a specific pain

Echo the 6 queries to the user as a numbered list before running them. Don't ask for approval — just transparency.

### Step 4 — Search and fetch

For each query:

1. `WebSearch` with `query=<q>`. Take top 10 results.
2. Rank with `lead-discovery` §"Source Ranking". Keep top 5 Tier-1 or Tier-3-with-domain-extraction URLs. Drop everything else.
3. For each kept URL, extract the candidate company domain.
4. Dedupe within this run AND against existing `data/leads.csv` (by normalized domain). Skip if seen.
5. `WebFetch` the company root domain. If the response is < 200 visible chars or contains "domain for sale" / "404", skip.
6. If the homepage links to `/about` or `/team`, optionally `WebFetch` that too (improves `description` + `size_hint`).
7. Parse fields per `lead-discovery` §"Per-Company Parsing". If `company` or `domain` can't be extracted, skip the row.
8. Add to candidates list.

**Stop conditions** (from the skill, §"Stop Conditions"):
- If you've made > 60 fetches and don't have `--n` candidates, return what you have.
- If > 70% of fetched pages are dead, surface this and suggest a query archetype shift.

### Step 5 — Bootstrap & write CSV

**CSV header** (canonical, from CLAUDE.md §2):

```
id,company,domain,country,size_hint,contact_page_url,description,fit_score,fit_notes,decision_maker_name,decision_maker_title,decision_maker_email,decision_maker_source,source_url,status,last_contacted_at,last_enriched_at,icp_slug,notes
```

1. If `data/leads.csv` doesn't exist or is empty → write just the header.
2. Read existing rows. Determine `next_id = max(existing id) + 1` (or `1` if empty).
3. For each new candidate (cap at `--n`):
   - Assign `id = next_id++`
   - Set `fit_score=` (empty — `/qualify-leads` fills this)
   - Set `decision_maker_*=` (empty — `/enrich-lead` fills this)
   - Set `status=new`
   - Set `last_contacted_at=` (empty)
   - Set `last_enriched_at=` (empty)
   - Set `icp_slug=<active slug>`
   - Set `notes=` (empty)
4. Write atomically: `data/leads.csv.tmp` → rename to `data/leads.csv` (see `xlsx-output` §"CSV writing rules").

### Step 6 — Regenerate xlsx

Invoke the `xlsx-output` skill's tier ladder. Don't block on failure.

### Step 7 — Report

Echo a tight summary:

```
Added: 23 leads (asked for 25; 7 dupes skipped, 3 dead pages skipped, 2 parse-failures).
Wrote: data/leads.csv (now 23 rows), data/leads.xlsx (regenerated via Python+openpyxl).
Top 3 by signal:
  1. Acme Inc (acme.com) — "Hiring 2 frontend engineers (Greenhouse), still on Pages Router."
  2. Beta Co (beta.io) — "Raised $3.2M seed in Feb 2026; landing page from 2024."
  3. Gamma Labs (gammalabs.dev) — "Launched on Product Hunt last week; docs site plain text."

Next: `/enrich-lead 1` to deep-dive, or `/write-email 1` to draft outreach (auto-enriches first).
```

## Hard rules

- **Never invent domains, companies, or facts.** If a query returns no usable results, surface that.
- **Never scrape LinkedIn, Facebook, Twitter, or marketplaces.** Honor `data/config.json` `source_denylist`.
- **Cap at 100 rows per run** regardless of `--n`.
- **Don't pad** — if you only found 18 real leads, write 18 and say so. Don't fill to 25 with low-quality entries.
- **Atomic CSV write** — temp file + rename, never partial-write the canonical file.
