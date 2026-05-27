# Leads Plugin — Agent Guide & Roadmap

> **Read this file first whenever a `/find-clients`, `/write-email`, or any other `leads:*` command runs.** It defines the data contracts, defaults, source policy, and phase status so every command behaves consistently.

This plugin turns the agent into a **lead generation assistant** for freelancers and small agencies. Given a description of the user's skill or service, it discovers prospective clients on the open web, records them in a spreadsheet, and drafts personalized cold outreach — all without any runtime or paid API.

---

## 1. Operating Principles

These are non-negotiable. Every command file must honor them.

| Principle | Detail |
|---|---|
| **Pure markdown** | No bundled Python/Node service. All work runs through `WebSearch`, `WebFetch`, `Bash`/`PowerShell`, `Read`, `Write`, `Edit`. |
| **Free sources only** | Google/Bing search, public company sites, public directories, GitHub, Product Hunt, Crunchbase free pages, job-board listings. **Never scrape LinkedIn or other ToS-protected sites.** Generate search URLs the user can click instead. |
| **Drafts, never sends** | `/write-email`, `/follow-up`, `/draft-linkedin` always write to `data/drafts/`. Never call an SMTP/Gmail API. |
| **Spreadsheet is canonical** | `data/leads.csv` is the source of truth. `data/leads.xlsx` is a derived view, regenerated whenever `leads.csv` changes. |
| **Lead-id stable** | Each lead has an integer `id` assigned at insert time and never reused. Commands accept `id` to act on a row. |
| **Default 25 leads** | `/find-clients` returns 25 by default. Override with `--n N` (cap: 100 per run). |
| **Honest about uncertainty** | If a fact (decision-maker email, company size) is guessed, mark with `~` prefix in the cell and surface the assumption in `notes`. |
| **No fabrication** | If web search yields no result for a row's `fit_notes`, leave it empty. Never invent. |

---

## 2. Data Contracts

### `data/leads.csv`

Header row — order matters; commands read by column name:

```
id,company,domain,country,size_hint,contact_page_url,description,fit_score,fit_notes,decision_maker_name,decision_maker_title,decision_maker_email,decision_maker_source,source_url,status,last_contacted_at,last_enriched_at,icp_slug,notes
```

| Column | Type | Notes |
|---|---|---|
| `id` | int | Auto-incremented, never reused |
| `company` | string | Display name |
| `domain` | string | Root domain, lowercase, no protocol/path |
| `country` | string | ISO-2 if known, else free text |
| `size_hint` | string | One of: `solo`, `2-10`, `11-50`, `51-200`, `201-1000`, `1000+`, `unknown` |
| `contact_page_url` | URL | Best-guess contact page |
| `description` | string | One-line, ≤180 chars |
| `fit_score` | int 0–100 | Set by `/qualify-leads` against active ICP |
| `fit_notes` | string | One specific reason this company fits the ICP. Used as email hook seed. |
| `decision_maker_*` | strings | Filled by `/enrich-lead` / `/find-decision-maker` |
| `source_url` | URL | Where the lead was originally discovered |
| `status` | string | `new`, `enriched`, `drafted`, `sent`, `replied`, `booked`, `lost`, `nurture` |
| `last_contacted_at` | ISO date | `YYYY-MM-DD` |
| `last_enriched_at` | ISO date | `YYYY-MM-DD` |
| `icp_slug` | string | Which ICP this lead was found for |
| `notes` | string | Free-text |

### `data/icps/<slug>.json`

```json
{
  "slug": "react-saas",
  "name": "Early-stage SaaS needing React work",
  "service_offered": "React + Next.js development",
  "target_industry": ["B2B SaaS", "Devtools"],
  "target_size": ["2-10", "11-50"],
  "target_geography": ["US", "UK", "EU", "remote-friendly"],
  "buying_signals": [
    "hiring frontend engineers",
    "recent seed/Series A",
    "outdated landing page",
    "no public-facing engineering team"
  ],
  "exclusion_signals": [
    "in-house design team >5",
    "enterprise/Fortune 500"
  ],
  "value_props": [
    "Ship MVP frontend in 3 weeks",
    "Migrate legacy React 16/17 to Next.js App Router"
  ],
  "signature_block": "— Lakshya\nFreelance React/Next.js — calendly.com/...",
  "created_at": "2026-05-27",
  "updated_at": "2026-05-27"
}
```

### `data/outreach.json`

```json
{
  "12": [
    {"status": "sent",    "channel": "email",    "at": "2026-05-27", "notes": "v1 intro"},
    {"status": "opened",  "channel": "email",    "at": "2026-05-28", "notes": ""},
    {"status": "replied", "channel": "email",    "at": "2026-05-30", "notes": "interested, asked for pricing"}
  ]
}
```

Key is the `id` from `leads.csv`.

---

## 3. Spreadsheet Generation Policy (`xlsx-output` skill)

`leads.csv` is always up to date. To produce `leads.xlsx`, try in this order and stop at the first success:

1. **Python** — `python -c "import pandas as pd; df=pd.read_csv('data/leads.csv'); df.to_excel('data/leads.xlsx', index=False, freeze_panes=(1,0))"`
2. **PowerShell ImportExcel** — `pwsh -c "Import-Csv 'data/leads.csv' | Export-Excel 'data/leads.xlsx' -FreezeTopRow -AutoSize"`
3. **Fallback** — leave `leads.xlsx` absent and tell the user "open `leads.csv` in Excel directly" plus install hints for one of the above.

Never block on xlsx; CSV is the contract.

---

## 4. Commands

All 17 are listed below with status. **Phase 0** commands are implemented; the rest are stubbed for incremental delivery.

### Discovery & qualification

| Command | Phase | What it does |
|---|---|---|
| `/find-clients` | 1 | Socratic Q&A → 5–8 web searches → 25 (default) leads into `leads.csv` |
| `/icp` | **0 ✅** | Define / list / activate Ideal Customer Profiles |
| `/qualify-leads` | 6 | Score every row's `fit_score` against active ICP |
| `/enrich-lead <id>` | 4 | Fetch company site, find decision maker, fill empty cells |
| `/find-decision-maker <id\|company>` | 4 | Identify likely buyer + best contact path |
| `/research-company <name>` | 4 | One-page brief for a single named target |

### Outreach

| Command | Phase | What it does |
|---|---|---|
| `/write-email <id> [--variant=intro\|value\|casual]` | 3 | Personalized cold-email draft → `data/drafts/<id>-<date>.eml` |
| `/follow-up <id> [--day=3\|7\|14]` | 5 | Follow-up or break-up draft |
| `/draft-linkedin <id>` | 5 | Shorter DM variant, no signature |
| `/reply-suggest <id>` | 5 | Suggest a reply to a pasted-in incoming message |

### Data ops

| Command | Phase | What it does |
|---|---|---|
| `/track-outreach <id> <status>` | 5 | Append to `outreach.json` + bump `status` on the row |
| `/verify-emails [--ids=...]` | 6 | Regex + DNS MX validation (no SMTP probe) |
| `/dedupe-leads` | 6 | Merge duplicate rows by domain or email |
| `/import-leads <file>` | 6 | Ingest external CSV/xlsx, dedupe on domain |
| `/export-crm [--format=hubspot\|pipedrive\|salesforce]` | 6 | Emit CRM-shaped CSV |

### Meta

| Command | Phase | What it does |
|---|---|---|
| `/lead-stats` | 6 | Pipeline snapshot per ICP |
| `/lead-config` | 0 stub | Defaults: `n`, output format, source allow/deny list, signature |

---

## 5. Roadmap

| Phase | Goal | Status |
|---|---|---|
| **0** | Plugin skeleton, `/icp`, data contracts, this CLAUDE.md | ✅ shipped |
| **1** | `/find-clients` MVP — 25 real rows from free web sources | ✅ shipped |
| **2** | xlsx generation + `lead-researcher` subagent for parallel discovery | xlsx ✅; subagent deferred |
| **3** | `/write-email` + email-personalization skill + templates | ✅ shipped — **MVP complete** |
| **4** | Enrichment trio: `/enrich-lead`, `/find-decision-maker`, `/research-company` | ✅ shipped |
| **5** | Tracking & follow-up loop: `/track-outreach`, `/follow-up`, `/reply-suggest`, `/draft-linkedin` | ✅ shipped |
| **6** | Quality & data ops: `/qualify-leads`, `/verify-emails`, `/dedupe-leads`, `/import-leads`, `/export-crm`, `/lead-stats` | ✅ shipped — **all 17 commands complete** |
| **7** _(stretch)_ | MCP wrapper (`mcp-server/`) — OpenCode / Hermes / any MCP harness can use the plugin. **Breaks the pure-markdown rule by necessity** — isolated under one subfolder. | ✅ shipped — **plugin complete** |

Each phase is independently shippable; the MVP for a freelancer end-to-end is **Phase 0 → 3**.

---

## 6. Agent Operating Rules (apply when running any leads command)

1. **Always read this file before acting** on a leads command. The data contracts above are binding.
2. **Resolve `<id>` arguments by reading `data/leads.csv`** — never operate on a row you haven't read.
3. **When `data/leads.csv` doesn't exist**, create it with just the header line on first write.
4. **After any write to `data/leads.csv`**, regenerate `data/leads.xlsx` via the policy in §3 (best-effort, don't block).
5. **For `WebFetch`**, prefer the company's own root domain pages (`/`, `/about`, `/team`, `/careers`, `/blog`). Avoid aggregator sites for primary facts.
6. **Cite sources** in `source_url` for every new row; if multiple, pick the most authoritative.
7. **Token budget** — `/find-clients` is the heaviest command. When fanning out searches, dispatch via the `lead-researcher` subagent (Phase 2+) so the orchestrator's context stays clean.
8. **Privacy** — never write personal email addresses into the CSV unless found on a publicly-listed company page (team/about/contact). Guessed addresses must be prefixed `~` (e.g. `~jane@acme.com`).

---

## 7. MCP Server *(Phase 7 — optional, for non-Claude harnesses)*

Under [`mcp-server/`](./mcp-server/) is a small Node package that exposes this plugin over Model Context Protocol. It exists so OpenCode, Hermes, and any other MCP-compatible agent can drive the same workflow against the same `data/` directory.

- **Tools** — CRUD primitives: `leads_list`, `leads_get`, `leads_upsert`, `leads_delete`, `leads_today`, `outreach_log`, `outreach_history`, `outreach_all`, `icp_list`, `icp_get`, `icp_create`, `icp_set_active`, `drafts_write`, `drafts_list`, `drafts_read`, `xlsx_regenerate`.
- **Prompts** — all 17 slash commands re-exposed by name (no `/`); the markdown body becomes the prompt content.
- **Resources** — `leads://CLAUDE.md`, `leads://commands/<file>`, `leads://skills/<name>/SKILL.md`, `leads://templates/<file>`, `leads://data/leads.csv`, `leads://data/outreach.json`, `leads://data/icps/<slug>.json`.

**Important — when running inside Claude Code, ignore the MCP server.** Claude Code reads the markdown commands/skills directly; the MCP server is only useful when the agent harness doesn't have native plugin support. The server reads and writes the same `data/` files Claude Code does, so both surfaces stay in sync.

Install / config: see [mcp-server/README.md](./mcp-server/README.md).

## 8. Glossary

- **ICP** — Ideal Customer Profile. The shape of company you sell to best. Drives search-query construction and `fit_score`.
- **Lead** — One row in `leads.csv`. Always tied to one ICP at discovery time.
- **Hook** — The specific, personal fact in `fit_notes` an email's opening line will reference.
- **Status** — Where the lead is in the funnel: `new → enriched → drafted → sent → replied → booked` (or `lost`/`nurture`).
