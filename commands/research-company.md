---
description: Pre-meeting briefing on one company. Does NOT write to leads.csv unless asked.
argument-hint: "<company-name | domain> [--save]"
---

# /research-company

Use **before a discovery call, intro meeting, or proposal** to walk in knowing what they do, where they are, and what to say. Produces a one-page markdown brief to stdout — does not touch `leads.csv` unless you pass `--save`.

**Read `CLAUDE.md` first.** Load:

- `lead-enrichment` — page priority, name/title parsing, signal extraction
- `icp-management` — to map their pains to your value props

## Arguments

- `<company-name | domain>` (required)
- `--save` — also append (or update) a row in `data/leads.csv` with whatever was found

## Run sequence

### Step 1 — Resolve to a domain

Same as `/find-decision-maker` Step 1. `WebSearch` if needed to map a name → official domain.

### Step 2 — Fetch ladder (budget: 6 fetches, higher than `/enrich-lead`)

Per `lead-enrichment` §1, walk:

1. Homepage — `<title>`, og:description, footer (location, copyright year), nav/footer link table
2. `/about` — narrative, founding story, mission
3. `/team` or `/leadership` — top 3 people with titles
4. `/careers` — open-role count and one job-description's stack mentions
5. `/blog` or `/news` — latest 2 post titles + dates
6. `/pricing` if linked — pricing model (per-seat / usage / enterprise-only), rough ACV inference

Stop early if the page yields nothing new.

### Step 3 — Generate the brief

Output a **markdown brief** with these exact sections (omit a section if you have nothing to put in it — don't fill with filler):

```markdown
# <Company> — Pre-meeting brief
*Researched <YYYY-MM-DD> · Domain: <domain>*

## What they do
<One sentence from the homepage hero or og:description. No marketing fluff — strip "world-class", "cutting-edge", etc.>

## Size & stage
- **Size:** <size_hint enum value + evidence, e.g. "11-50 (12 visible on /team)">
- **Stage:** <funding stage or self-funded / bootstrapped / agency / etc.>
- **Founded:** <year, if available>
- **Location:** <city, country>

## Recent moves *(last 6 months)*
- [<date>] <one-line summary of blog post / press / launch / funding> — <source URL>
- [<date>] <another>
- *(omit if nothing in last 6 months)*

## Tech & tooling *(visible signals only)*
- **Stack:** <Next.js, Postgres, etc. — only what's visible in /careers job descriptions or view-source>
- **Hosting:** <Vercel/AWS/Heroku, if discoverable from headers/footer>
- **Hiring for:** <count> open roles, mostly <function>

## People to know
1. **<Name>**, <Title> — <one-line note on background or recent post> · <source URL>
2. **<Name>**, <Title> — <…>
3. **<Name>**, <Title> — <…>

## Likely pains *(mapped to your ICP's value props)*
- <Pain inferred from a signal> → addressed by your "<value_prop>"
- <Another>

## Conversation openers *(2-3 specific questions you could lead with)*
1. <Question that references a specific fact from above>
2. <Another specific question>
3. <A softer warm-up if you have it>

## Sources
- <URL 1>
- <URL 2>
- <URL 3>
```

### Step 4 — Quality bar

Before printing, sanity-check:

- **Every section cites a URL** for its facts (in the section itself or in the Sources block).
- **No filler.** Empty section = delete the section, don't pad with generalities.
- **"What they do" is one sentence**, not a paragraph.
- **"Conversation openers" reference specific facts** from earlier sections — generic ones like "How's growth going?" don't ship.
- **Likely pains are inferred from a signal**, not assumed from the industry. If you don't have a signal, omit that section.

### Step 5 — Save (only if `--save`)

If `--save` was passed:

1. Check `data/leads.csv` for an existing row with the same normalized `domain`.
2. If found → update fields per `lead-enrichment` §7 row-update contract (don't overwrite filled cells; append `fit_notes` and `notes`).
3. If not found → append a new row with a fresh `id`, `status=enriched`, `icp_slug=<active>`, `last_enriched_at=today`.
4. Regenerate `data/leads.xlsx`.
5. Echo: `Saved as row <id>.`

Without `--save`, no files change.

## Hard rules

- **6-fetch budget.** Higher than `/enrich-lead` but still bounded.
- **No paid sources.** Crunchbase free pages and the company's own site only.
- **No fabrication.** Empty section is fine; invented facts are not.
- **Cite every claim** with a URL.
