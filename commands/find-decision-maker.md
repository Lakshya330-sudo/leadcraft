---
description: Identify the likely buyer at a company and the best public contact path
argument-hint: "<id> | <company-name-or-domain>"
---

# /find-decision-maker

A **focused alternative to `/enrich-lead`** when you only need the right person + how to reach them, not the full row update. Use this when:

- `/enrich-lead` ran but couldn't find a decision maker (this command searches wider)
- You have a company name from a meeting/email and want to know who to pitch (no row needed)

**Read `CLAUDE.md` first.** Load:

- `lead-enrichment` — role-table by service type, name/title parsing, email patterns
- `icp-management` — to read `service_offered`

## Arguments

`$ARGUMENTS` is either:
- An integer `<id>` → look up the row in `data/leads.csv`
- A free-text `<company-name>` or `<domain>` → no row, treat as a one-shot lookup

## Run sequence

### Step 1 — Resolve input

If integer: read row from `data/leads.csv`. If row not found, list 5 nearest and stop.

If text: try to resolve to a domain.
- Looks like a domain (`acme.com`, `acme.io`) → use directly.
- Looks like a name → `WebSearch` with `"<name>" official site`, pick the top result that matches the name in its `<title>`, use that domain.

### Step 2 — Determine target role

From the active ICP's `service_offered`, look up the target role in `lead-enrichment` §2. Adjust for `size_hint`:

- `solo` or `2-10` → target founder/CEO regardless of service
- `11-50` → primary target from the table
- `51+` → primary + one backup (sometimes a Head-of layer sits between founder and the function)

### Step 3 — Search the company's own pages first (budget: 3 fetches)

Same priority as `/enrich-lead` but tighter:

1. Fetch `/team` or `/leadership` (whichever the homepage links to). Apply parsing patterns from `lead-enrichment` §3. If you find the right title, you're done — skip to Step 5.
2. Fetch `/about`. Founders are often inline here.
3. Fetch `/blog` recent posts. Bylines on engineering posts reveal CTO; marketing posts reveal CMO/Head of Content.

### Step 4 — Wider web search (only if Step 3 yielded nothing)

If still no name:

1. `WebSearch` with `"<role>" "<company>"` — e.g. `"CTO" "Acme Inc"` or `"Head of Engineering" site:acme.com`
2. Inspect top results — press articles, podcast appearances, conference talks, GitHub orgs. Capture name + title from result snippets.
3. If still nothing, **generate a LinkedIn search URL** for the user to open manually:

```
https://www.linkedin.com/search/results/people/?keywords=<role>%20<company>&origin=GLOBAL_SEARCH_HEADER
```

Surface this URL in the output. **Never** scrape LinkedIn.

### Step 5 — Resolve contact path

Apply the email tier ladder from `lead-enrichment` §4 (Tier 1 → 4). For Tier 4 (no email derivable), capture:

- `contact_page_url` (from existing row or homepage `/contact` link)
- A LinkedIn-DM URL: `https://www.linkedin.com/in/<best-guess-slug>/` only as a generated *search* URL, not a profile URL (you don't know the slug)
- Twitter/X handle if mentioned on the company site

### Step 6 — Output

**If invoked with an `<id>`**, update the row in `data/leads.csv` per `lead-enrichment` §7 (decision-maker fields, source, `last_enriched_at` if newly populated). Regenerate xlsx.

**If invoked with a free-text name**, do **not** create a row. Just print the result to stdout:

```
Target at Acme Inc (acme.com):
  Name:       Sarah Chen
  Title:      CTO (Co-founder)
  Source:     https://acme.com/team
  Email:      sarah@acme.com  ✅ (Tier 1: found verbatim)
  Backup:     https://www.linkedin.com/in/sarahchen-acme  (manual DM)

To save this as a lead row, run /import-leads on a CSV containing Acme,
or /find-clients --icp=<active> --quick to add it via the discovery loop.
```

If you ended at LinkedIn-URL-fallback (no name found):

```
Couldn't find a decision maker on Acme's own pages.
For manual lookup, open:
  https://www.linkedin.com/search/results/people/?keywords=CTO%20Acme%20Inc

When you've found the name, run /enrich-lead <id> --refetch with the name in the notes, or update the row manually.
```

## Hard rules

- **3-fetch budget on company pages.** Wider search adds 1–2 search calls but no more.
- **Never scrape LinkedIn / X / Facebook.** Generate URLs only.
- **Never invent.** "Likely target: CTO" is a role guess; "Likely target: Sarah Chen" is a fabrication unless cited.
- **Always cite** `decision_maker_source` with a real URL.
