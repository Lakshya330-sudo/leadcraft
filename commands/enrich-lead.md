---
description: Deep-dive on one lead — find decision maker, recent signals, tech stack, update the row
argument-hint: "<id> [--refetch]"
---

# /enrich-lead

**Read `CLAUDE.md` at the project root first** — column schema, source policy, no-fabrication rule. Then load:

- `lead-enrichment` — page priority, name/title parsing, email patterns, signal extraction, row-update contract
- `icp-management` — to read `service_offered` so you target the right decision-maker role
- `xlsx-output` — for the post-write regeneration

## Arguments

- `<id>` (required) — row id in `data/leads.csv`
- `--refetch` — re-run even if `last_enriched_at` is already set (otherwise this command short-circuits with "already enriched on YYYY-MM-DD; pass --refetch to redo")

## Run sequence

### Step 1 — Read context

1. Read `data/leads.csv`, find row `<id>`. If not found, list 5 nearest ids and stop.
2. If `last_enriched_at` is set and `--refetch` was not passed → echo `Row <id> already enriched on <date>. Pass --refetch to redo.` Stop.
3. Read active ICP for `service_offered` and `target_industry` (decides which decision-maker title to hunt for, per `lead-enrichment` §2).

### Step 2 — Fetch loop (budget: 4 fetches max)

Walk the page-priority ladder from `lead-enrichment` §1:

1. **Fetch homepage** (`https://<domain>/`). Parse `<title>`, og:description, footer, and the `<nav>`/`<footer>` link table. Identify the URLs of `/team`, `/about`, `/careers`, `/blog`, `/contact` if linked.
2. **Fetch the team/leadership page** (highest yield). Apply name+title parsing patterns from `lead-enrichment` §3. Pick the decision maker per §2's role-table, biased by `size_hint`.
3. **Fetch /careers** if no decision maker yet OR if you need signals: count open roles, extract stack from one job description.
4. **Fetch /blog (latest post) OR /press** if no recent signals yet.

Stop fetching as soon as you have:
- A decision maker name + title, AND
- At least one new buying signal beyond what's already in `fit_notes`.

If you've made 4 fetches and still don't have a decision maker, accept the gap — don't keep digging.

### Step 3 — Resolve email

Apply the tier ladder from `lead-enrichment` §4:

1. Scan all fetched pages for a public email matching `[\w.+-]+@<domain>` — that's Tier 1 if it belongs to the decision maker.
2. If you found any email on `<domain>` (even a generic `info@` or `hello@`), infer the pattern (§4 table) and apply it to the decision maker's name → Tier 2 (`~` prefix).
3. No emails observed anywhere → Tier 3 generic guess (`~` prefix, also list 1–2 alternates in `notes`).
4. Contact-form-only → Tier 4 (leave email empty, set `decision_maker_source` to the contact URL).

### Step 4 — Extract buying signals

Per `lead-enrichment` §5, append one short, dated sentence to `fit_notes` for any of:

- Hiring volume (e.g. `Hiring 3 frontend engineers on Greenhouse, posted Apr 2026.`)
- Funding (e.g. `Raised $4M Series A in Feb 2026.`)
- Launch (e.g. `Launched mobile app on Product Hunt Apr 12.`)
- Rebrand / partnership / pricing change as applicable

Use `; ` as separator between existing and new content in `fit_notes`. **Never overwrite** prior `fit_notes`.

### Step 5 — Tech-stack scan (optional, cheap)

Per `lead-enrichment` §6, capture any visible stack signals from job listings, homepage view-source, or footer. Append one line to `notes`:

```
stack: Next.js (Pages Router), Postgres, Vercel
```

Skip silently if nothing detectable. Don't fabricate.

### Step 6 — Write back

Update `data/leads.csv` per `lead-enrichment` §7's row-update contract:

| Cell | Action |
|---|---|
| `decision_maker_name` | Set if found |
| `decision_maker_title` | Normalized per §3 |
| `decision_maker_email` | Tier 1/2/3/4 per §4 |
| `decision_maker_source` | URL where the name was found |
| `country`, `size_hint` | Fill if previously empty |
| `fit_notes` | Append (don't overwrite) |
| `notes` | Append stack/pattern notes |
| `last_enriched_at` | Today (`YYYY-MM-DD`) |
| `status` | `new` → `enriched`; leave alone otherwise |

Atomic write (temp file → rename). Regenerate `data/leads.xlsx` (best-effort via `xlsx-output` skill).

### Step 7 — Report

```
Enriched: row 12 — Acme Inc (acme.com)
  Decision maker: Sarah Chen, CTO  (source: acme.com/team)
  Email:          ~sarah@acme.com  (Tier 2: pattern inferred from hello@acme.com)
  New signals:    "Hiring 2 frontend engineers on Greenhouse (Apr 2026); $3.2M seed Feb 2026."
  Stack:          Next.js (Pages Router), Postgres, Vercel
  Fetches used:   3 / 4

Next: /write-email 12  (uses this enrichment for the hook)
```

If anything is missing, surface the gap explicitly:

```
⚠ Could not find a decision maker on /team or /about. Try:
   /find-decision-maker 12   (will try a wider web search + LinkedIn URL fallback)
```

## Hard rules

- **4-fetch budget.** Don't burn tokens chasing low-yield pages.
- **Never fabricate** names, titles, or emails.
- **Always `~`-prefix** any email that wasn't found verbatim on the company's own pages.
- **Never overwrite** existing `fit_notes`; append.
- **Atomic CSV writes**, regenerate xlsx best-effort.
