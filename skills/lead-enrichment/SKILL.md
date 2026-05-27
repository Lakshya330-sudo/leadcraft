---
name: lead-enrichment
description: How to deepen one company row — which pages to fetch, how to extract decision-maker name/title, how to infer email patterns, how to spot recent buying signals. Load whenever `/enrich-lead`, `/find-decision-maker`, or `/research-company` runs.
---

# Lead Enrichment

A `find-clients` row gives you a domain and one fact. **Enrichment turns that into a person, a title, a best-guess email, and a list of recent signals** — using only the company's own public pages plus a few well-known directories.

## 1. Page fetch priority

For a domain `example.com`, attempt fetches in this order. Stop fetching once you have everything Step 5 needs.

| Order | Path(s) | What you're looking for |
|---|---|---|
| 1 | `https://example.com/` (homepage) | `<title>`, og:description, footer links, footer address, copyright line |
| 2 | `/about`, `/about-us`, `/company`, `/our-story` | Company narrative, sometimes founders inline |
| 3 | `/team`, `/people`, `/leadership`, `/founders` | **Decision maker name + title** (highest-value page) |
| 4 | `/careers`, `/jobs`, `/work-with-us` | Hiring signals + tech stack + team-size hint |
| 5 | `/blog` (latest post) or `/news`, `/press` | Recent moves: launches, fundraising, partnerships, rebrands |
| 6 | `/contact` | Public email pattern + phone/address |
| 7 | _Fallback:_ `crunchbase.com/organization/<slug>` | Funding stage, size, founding date — read only if 1–6 didn't yield enough |

**Don't fetch all of these blindly.** Walk top-down and stop when Step 5 is satisfied.

### Link-discovery shortcut

The homepage `<nav>` and `<footer>` usually link to all the secondary pages with predictable text. Parse anchor `text + href` pairs from the homepage once, then jump straight to whichever paths match `(?i)team|about|career|blog|contact`.

## 2. Decision-maker selection by service type

Read `service_offered` from the active ICP, then target the right buyer:

| Service | Primary target | Fallback (small co.) | Bad target |
|---|---|---|---|
| Frontend / web dev | CTO, Head of Engineering | Founder / CEO | Head of Sales |
| Backend / infra / DevOps | CTO, VP Engineering, Head of Platform | Founder | Head of Marketing |
| Mobile dev | CTO, Head of Mobile | Founder | Anyone non-eng |
| Brand / visual design | CMO, Head of Marketing, Brand Lead | Founder | CTO |
| Product / UX design | Head of Product, Head of Design | Founder | Sales/Finance |
| Copy / content marketing | Head of Content, Content Marketer | CMO / Founder | CTO |
| Data / ML / analytics | Head of Data, VP Eng | CTO / Founder | CMO |
| Sales / GTM consulting | VP Sales, CRO, Head of GTM | Founder | CTO |
| Ops / RevOps | COO, Head of Operations | Founder | CTO |

**Size rule:** if `size_hint` is `solo` or `2-10`, target the founder/CEO regardless of the table — at that scale the founder makes every buying decision.

## 3. Parsing names + titles from a `/team` page

Most team pages use one of these patterns. Try them in order:

### Pattern A — card grid (most common, modern CMS)

```html
<div class="team-member">
  <img src="...">
  <h3>Sarah Chen</h3>
  <p>Co-founder & CTO</p>
</div>
```

Regex (conceptual): repeated `<h\d>(?P<name>[^<]+)</h\d>\s*<p>(?P<title>[^<]+)</p>` blocks.

### Pattern B — name + title on one line

```
Sarah Chen — Co-founder & CTO
Sarah Chen, CTO
Sarah Chen | Chief Technology Officer
```

### Pattern C — Notion / linear bare list

Sometimes just a names list with role in a separate column. Need to fetch the page and read the visible text top-to-bottom.

### Pattern D — LinkedIn embeds (do NOT follow)

Some team pages embed LinkedIn widgets that show names but link out. Capture the visible name + title from the embed text. **Never click through to LinkedIn URLs** (CLAUDE.md source policy).

### Title normalization

Map common variations to the canonical title used in `decision_maker_title`:

| Found on page | Stored |
|---|---|
| CEO, Chief Executive Officer, Founder & CEO | `CEO` (also set founder flag in notes) |
| CTO, Chief Technology Officer, Co-founder & CTO | `CTO` |
| VP Engineering, VP of Engineering, VPE | `VP Engineering` |
| Head of Engineering, Engineering Lead, Eng Lead | `Head of Engineering` |
| CMO, Head of Marketing, Marketing Lead, VP Marketing | normalize to first form found, prefer `CMO` if present |

Keep founder/co-founder annotation in `notes` rather than the title field.

## 4. Email pattern inference

Order of preference for `decision_maker_email`:

### Tier 1 — Directly discovered (no prefix)

Found verbatim on the site:
- `sarah@example.com` on the team page
- `s.chen@example.com` in a press release
- `sarah.chen@example.com` in a blog post byline

→ Use as-is, **no `~` prefix**.

### Tier 2 — Pattern inferred from a discovered email (prefix `~`)

You found `john.smith@example.com` (CEO) and you need `sarah.chen@example.com` for the CTO:

- Observed pattern: `firstname.lastname@`
- Inferred for Sarah Chen: `~sarah.chen@example.com`

Common patterns to recognize:

| Observed | Pattern key |
|---|---|
| `john@example.com` | `firstname@` |
| `j@example.com` | `firstinitial@` |
| `john.smith@example.com` | `firstname.lastname@` |
| `johnsmith@example.com` | `firstnamelastname@` |
| `jsmith@example.com` | `firstinitiallastname@` |
| `john.s@example.com` | `firstname.lastinitial@` |
| `john-smith@example.com` | `firstname-lastname@` |
| `j.smith@example.com` | `firstinitial.lastname@` |

### Tier 3 — Generic guess (prefix `~`, surface uncertainty loudly)

No company emails observed anywhere. Default to **two** of the most likely patterns for `notes`, write only **one** in `decision_maker_email`:

- For 1–10 person companies: `~firstname@example.com`
- For 11+ person companies: `~firstname.lastname@example.com`

Add to `notes`: `email-pattern: guessed (no observed emails); also try jane@/jane.doe@/janed@`.

### Tier 4 — Refuse

If the page is corporate-locked behind a contact form with no public email anywhere, set `decision_maker_email=` (empty) and `decision_maker_source=<contact_page_url>`. Add `notes: contact-form-only; no email pattern derivable.`

## 5. Buying-signal extraction

Every enrichment pass should attempt to append at least one new line to `fit_notes` (separator: `; `). Look for:

| Signal | Where to find it |
|---|---|
| Hiring volume | Count of open roles on `/careers` (>3 = active growth) |
| Hiring tech stack | Job description body — extract `React`, `Next.js`, `Postgres`, etc. |
| Recent funding | `/about`, `/press`, or Crunchbase free page — extract round + amount + date |
| Recent launch | Latest `/blog` post if dated < 90 days and contains "launching", "introducing", "now live" |
| Rebrand | Blog post with "we rebranded", "new identity", "redesigned" in last 6 months |
| Partnership / integration | Blog or press with "now integrates with", "partnered with" |
| Pricing change | `/pricing` page recently updated (hard to detect without git diff — soft signal only) |
| Open-source push | GitHub org with recent activity in last 60 days |

**Each signal must be one short sentence with a date or count.** No vague observations.

## 6. Tech-stack hints (optional, stored in `notes`)

Quick scans, no deep crawling:

- Job listings text → explicit stack mentions
- Homepage view-source → framework signatures:
  - `_next/static/` → Next.js
  - `_nuxt/` → Nuxt
  - `data-reactroot` / `__NEXT_DATA__` → React / Next
  - `ng-version` → Angular
  - `data-svelte` → SvelteKit
  - `wp-content/` → WordPress
  - `cdn.shopify.com` → Shopify
- Footer "Powered by …" lines

Append to `notes`: `stack: Next.js (Pages Router), Postgres, Vercel`. One line max.

## 7. Row update contract

After enrichment, write back to `data/leads.csv`:

| Field | Update rule |
|---|---|
| `decision_maker_name` | Always set if found (overwrite). |
| `decision_maker_title` | Normalize per §3 before writing. |
| `decision_maker_email` | Tier 1 wins. Tier 2/3 only if cell was empty OR existing value was Tier 3 guess. |
| `decision_maker_source` | URL where the name was found. |
| `last_enriched_at` | Today (`YYYY-MM-DD`). |
| `status` | Bump `new` → `enriched`. Don't downgrade `drafted`/`sent`/`replied`/`booked`. |
| `fit_notes` | **Append** new signals with `; ` separator; never overwrite the original. |
| `country`, `size_hint` | Fill if previously empty; don't overwrite. |
| `notes` | Append tech-stack and pattern-guess notes with `; ` separator. |

Then regenerate `data/leads.xlsx` via `xlsx-output` skill.

## 8. Cost / token discipline

Enrichment can balloon if you fetch every page. Hold the line:

- **Max 4 `WebFetch` calls per company** for `/enrich-lead`. If you don't have a decision maker after 4 fetches, stop and report a gap.
- **Max 6 fetches per company** for `/research-company` (it needs more for the pre-meeting brief).
- Prefer `/team` and `/about` first — they have the highest yield per fetch.
- If a fetch returns a SPA shell (< 500 visible chars, no real content), don't keep fetching nested paths on that domain.

## 9. What never happens

- ❌ Scraping LinkedIn, Twitter, Facebook profiles. Generate search URLs only.
- ❌ Calling Hunter.io / Apollo / Clearbit (free-sources-only policy).
- ❌ SMTP-probing a guessed email to validate it (`/verify-emails` does DNS-MX only).
- ❌ Inventing a name to fill a blank `decision_maker_name`. Empty is fine; fake is not.
