---
name: lead-discovery
description: How to construct web-search queries for lead discovery, rank sources, and parse company facts off a homepage. Load whenever `/find-clients` runs or any command needs to discover new domains.
---

# Lead Discovery

The goal is to turn an **ICP** (Ideal Customer Profile) into a list of **real companies on real domains** that match it — using only free web search and public pages.

## 1. Query Construction

Build **5–8 queries per run**. Each query targets a different angle so results don't overlap. Mix three query archetypes:

### A. Buying-signal queries (highest-converting)
Search for the *behavior* that indicates need, not the company type.

| ICP signal | Query template |
|---|---|
| "hiring frontend engineers" | `"we're hiring" "frontend" site:greenhouse.io <industry>` |
| "hiring frontend engineers" | `"react" OR "next.js" "hiring" site:wellfound.com` |
| "recent fundraising" | `"raised our seed" OR "Series A" <industry> 2025..2026` |
| "outdated landing page" | _(skip — too noisy; flag manually in `fit_notes`)_ |
| "rebrand announcement" | `"we rebranded" OR "new identity" <industry>` |
| "new product launch" | `"launching" site:producthunt.com <industry>` |
| "moving off platform" | `"migrating from <competitor>" OR "moved off <competitor>"` |

### B. Directory queries (broad fill)
Use to bulk-find companies in the right shape.

| Goal | Query template |
|---|---|
| Funded startups | `site:crunchbase.com/organization <industry> <geography>` |
| Open-source-friendly | `site:github.com <stack> "we're hiring" OR "careers"` |
| Indie SaaS | `site:indiehackers.com OR site:producthunt.com <industry>` |
| Local services | `<industry> <city> "contact us"` |
| Tech-stack-specific | `"built with <stack>" <industry> -site:medium.com -site:dev.to` |

### C. Long-tail queries (rifle, not shotgun)
Pull the user's `service_offered` and `value_props` into the query directly.

| Pattern | Example for "React + Next.js development" |
|---|---|
| Pain-driven | `"our website is" "slow" OR "outdated" <industry>` |
| Stack mismatch | `"WordPress" "B2B SaaS" -site:wordpress.org` (companies that probably shouldn't be on WP) |
| Visible job-ad pain | `"looking for" "react" "contract" OR "fractional"` |

### Anti-patterns (don't do these)

- ❌ `site:linkedin.com/in/...` — ToS violation, also Google rate-limits these hard.
- ❌ Single-word queries like `SaaS startup` — useless volume.
- ❌ Quoted full sentences like `"we need help with our React app"` — almost no real results.
- ❌ Marketplace-only queries (`site:upwork.com`) — these are competitors, not clients. Respect `data/config.json` `source_denylist`.

## 2. Source Ranking

When `WebSearch` returns 10 candidate URLs per query, rank them before fetching:

| Tier | Source kind | Action |
|---|---|---|
| 1 | Company's own root domain (`acme.com`, `acme.co`) | Always fetch homepage + `/about` |
| 2 | Press / news ABOUT the company (TechCrunch, Hacker News) | Fetch for `fit_notes` only |
| 3 | Job boards (Greenhouse, Lever, Wellfound) | Extract the company name, then fetch their root domain |
| 4 | Directories (Crunchbase, ProductHunt) | Use for size_hint / funding stage |
| ❌ | LinkedIn, Facebook, Twitter, marketplaces | Skip; generate URL for user to open manually |

**Domain extraction from job-board URLs:**
- Greenhouse: `boards.greenhouse.io/<slug>` → search `<slug>` for its own site
- Lever: `jobs.lever.co/<slug>` → same
- Wellfound: `wellfound.com/company/<slug>` → same

## 3. Per-Company Parsing (after WebFetch)

For each candidate domain, fetch the homepage. Extract these fields with a single pass:

| Field | Where to look | Acceptance test |
|---|---|---|
| `company` | `<title>` tag → strip " - ", " \| " suffixes | Non-empty, < 80 chars |
| `domain` | The fetched URL, normalize (lowercase, strip `www.`, no path) | Matches `^[a-z0-9.-]+\.[a-z]{2,}$` |
| `description` | `<meta name="description">` OR first `<h1>` + `<h2>` | < 180 chars, no marketing fluff like "world-class" |
| `country` | Footer address, `/contact` page, or top-level domain (.de, .uk, etc.) | ISO-2 if confident, else "" |
| `size_hint` | `/team` page card count OR `/careers` job count OR Crunchbase | One of the enum buckets in CLAUDE.md §2 |
| `contact_page_url` | `<a href>` containing "contact" or "/contact" | Absolute URL |
| `fit_notes` | **The specific buying-signal sentence**. One concrete fact tied to an ICP signal. | 1–2 sentences, must cite something on the page |
| `source_url` | The original search-result URL that led here | Always set |

### `fit_notes` quality bar

A good `fit_notes` reads like a one-line answer to "why this company, right now?"

- ✅ `"Hiring 2 frontend engineers (Greenhouse, posted 3 weeks ago) and still on Pages Router."`
- ✅ `"Raised $3.2M seed in Feb 2026; landing page hasn't changed since 2024."`
- ✅ `"Launched on Product Hunt last week; 800+ upvotes but their docs site is plain text."`
- ❌ `"They are a SaaS company."` — restates ICP, no signal
- ❌ `"Could benefit from our services."` — fabrication
- ❌ `""` — empty is *acceptable*, fabrication is not

If you can't find a signal-grade fact, leave it empty and let `/enrich-lead` fill it later.

## 4. Deduplication

Within a single `/find-clients` run AND against existing `data/leads.csv`:

1. Normalize `domain`: lowercase, strip `https?://`, strip `www.`, strip trailing `/` and path.
2. Skip if normalized domain already exists in either set.
3. Also skip parked domains: any homepage where the entire body is < 200 visible chars or contains only "This domain is for sale".

## 5. Run Loop (used by `/find-clients`)

```
1. Read active ICP from data/icps/_active.txt
2. Generate 6 queries (mix: 3 buying-signal, 2 directory, 1 long-tail)
3. For each query (in parallel via lead-researcher subagent when available):
     results = WebSearch(query, n=10)
     for url in ranked_top_5(results):
         domain = extract_domain(url)
         if domain in seen: continue
         page = WebFetch(domain root + /about if linked)
         row = parse_company(page, source_url=url)
         if row passes acceptance tests: add to candidates
4. Sort candidates by signal strength (presence of explicit buying signals)
5. Take top --n (default 25)
6. Append to data/leads.csv with status=new, icp_slug=<active>
7. Regenerate data/leads.xlsx via xlsx-output skill
8. Report: added, dupes-skipped, top-3-by-signal
```

## 6. Stop Conditions

Bail out and tell the user honestly when:

- All 6 queries return < 3 usable results each → the ICP is too narrow; suggest broadening industry or geography.
- After fetching, > 70% of pages are parked / 404 / login-walled → switch to different query archetypes.
- Total fetches > 60 without hitting `--n` → return what you have, don't pad.
