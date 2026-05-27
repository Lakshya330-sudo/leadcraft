---
name: icp-management
description: Schema, validation, and scoring rubric for Ideal Customer Profiles in the leads plugin. Load whenever a command reads, writes, or scores against an ICP.
---

# ICP Management

An **Ideal Customer Profile (ICP)** is the lens every lead is discovered and scored through. One JSON file per ICP under `data/icps/<slug>.json`. The active ICP slug lives in `data/icps/_active.txt`.

## Schema (authoritative — also mirrored in `CLAUDE.md` §2)

```json
{
  "slug":               "react-saas",
  "name":               "Early-stage SaaS needing React work",
  "service_offered":    "React + Next.js development",
  "target_industry":    ["B2B SaaS", "Devtools"],
  "target_size":        ["2-10", "11-50"],
  "target_geography":   ["US", "UK", "EU", "remote-friendly"],
  "buying_signals":     ["hiring frontend engineers", "recent seed/Series A"],
  "exclusion_signals":  ["in-house design team >5", "enterprise/Fortune 500"],
  "value_props":        ["Ship MVP frontend in 3 weeks", "..."],
  "signature_block":    "— Lakshya\nFreelance React/Next.js — calendly.com/...",
  "created_at":         "2026-05-27",
  "updated_at":         "2026-05-27"
}
```

### Required fields

`slug`, `name`, `service_offered`, `target_industry` (≥1), `value_props` (≥1), `created_at`. Everything else may be empty arrays / strings.

### Enum: `target_size`

`solo`, `2-10`, `11-50`, `51-200`, `201-1000`, `1000+`.

### Suggested buying signals by service type

When proposing options in `/icp` step 5, draw from these:

| Service kind | Suggested signals |
|---|---|
| Frontend / web dev | hiring frontend, recently funded, outdated landing page, slow Core Web Vitals, no design system, migrating from WordPress |
| Backend / infra | hiring backend/SRE, AWS bill anxiety posts, scaling pains in changelog, monolith→microservices in job ads |
| Brand / design | rebrand announcement, raised funding, new CMO, inconsistent visual identity |
| Copywriting / content | hiring content marketer, thin blog, no SEO, new product launch |
| Mobile dev | iOS/Android job listings, App Store rating drop, no app yet for a web-only product |
| Data / ML | hiring data engineer, "moving off spreadsheets" mentions, new analytics tool announced |

## Scoring rubric (for `/qualify-leads`)

`fit_score` is 0–100, computed by:

| Component | Max | Rule |
|---|---|---|
| Industry match | 30 | +30 if `target_industry` matches; +10 if adjacent |
| Size match | 20 | +20 exact match; +10 one bucket off |
| Geography match | 10 | +10 match; 0 otherwise |
| Buying signals | 30 | +10 per signal observed in `fit_notes` / `description` / enrichment, cap 30 |
| Exclusion signals | -40 | -20 per exclusion observed, no floor (can drive below 0; clamp to 0) |
| Value-prop relevance | 10 | +10 if at least one value prop addresses a stated pain |

Clamp final to `[0, 100]`. Tiebreaker is `last_enriched_at` desc.

## Validation checklist before write

- `slug` matches `^[a-z0-9-]+$`
- No required field empty
- File at `data/icps/<slug>.json` doesn't already exist (else append `-2`, `-3`, ...)
- Dates are `YYYY-MM-DD`

## Reading the active ICP

```
read data/icps/_active.txt → slug
read data/icps/<slug>.json → the profile
```

If `_active.txt` is missing or points to a non-existent file, prompt the user to run `/icp use <slug>` or `/icp new`.
