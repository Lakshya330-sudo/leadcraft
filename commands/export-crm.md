---
description: Export leads as a CRM-shaped CSV (HubSpot, Pipedrive, or Salesforce)
argument-hint: "[--format=hubspot|pipedrive|salesforce] [--status=new,sent,...] [--icp=<slug>]"
---

# /export-crm

Emit a CSV file shaped for one of the major CRMs' import wizards. Doesn't push to the CRM (no API keys, free-sources-only policy) — produces a file you upload via the CRM's "Import" UI.

**Read `CLAUDE.md` first.** Load `xlsx-output` (for atomic write conventions).

## Arguments

- `--format=<hubspot|pipedrive|salesforce>` — required if no default in `data/config.json`. Default `hubspot`.
- `--status=<comma,list>` — only export rows in these statuses. Default: all except `lost`.
- `--icp=<slug>` — only export rows tagged with this ICP. Default: all.

## Run sequence

### Step 1 — Read and filter

1. Read `data/leads.csv`.
2. Apply `--status` filter (default: any except `lost`).
3. Apply `--icp` filter (default: all).
4. Stop with a friendly message if 0 rows match.

### Step 2 — Map to the chosen CRM's schema

#### HubSpot (Contacts + Companies)

HubSpot imports best when you split into Contact + Company rows, but a single combined row also works via "Contact and Company" import. We emit the combined form:

| HubSpot column | From |
|---|---|
| `First Name` | first token of `decision_maker_name` |
| `Last Name` | remainder of `decision_maker_name` |
| `Email` | `decision_maker_email` (strip `~` prefix — HubSpot rejects it) |
| `Job Title` | `decision_maker_title` |
| `Company Name` | `company` |
| `Website URL` | `https://<domain>` |
| `Country/Region` | `country` |
| `Lifecycle Stage` | mapped from `status`: `new`/`enriched` → `Lead`; `drafted`/`sent` → `Marketing Qualified Lead`; `replied`/`booked` → `Sales Qualified Lead`; `nurture` → `Lead` |
| `HubSpot Owner` | empty — let HubSpot's assignment rules pick |
| `Notes` | `fit_notes + "; " + notes` |
| `Source` | `source_url` |

#### Pipedrive (Persons + Organizations)

| Pipedrive column | From |
|---|---|
| `Person - Name` | `decision_maker_name` |
| `Person - Email` | `decision_maker_email` (strip `~`) |
| `Person - Job Title` | `decision_maker_title` |
| `Organization - Name` | `company` |
| `Organization - Address` | `country` (best we have without enrichment) |
| `Organization - Website` | `https://<domain>` |
| `Deal - Title` | `<service_offered from ICP> for <company>` |
| `Deal - Value` | empty |
| `Deal - Stage` | mapped from `status`: `new`/`enriched` → `Lead In`; `drafted` → `Contact Made`; `sent` → `Contact Made`; `replied` → `Demo Scheduled` (loose mapping); `booked` → `Demo Scheduled`; `nurture` → `Lead In` |
| `Note` | `fit_notes; notes` |

#### Salesforce (Lead object)

| Salesforce column | From |
|---|---|
| `Lead - First Name` | first token of `decision_maker_name` |
| `Lead - Last Name` | remainder (required — Salesforce won't accept empty Last Name; use `[Unknown]` if missing) |
| `Lead - Company` | `company` (required by Salesforce — won't accept empty) |
| `Lead - Title` | `decision_maker_title` |
| `Lead - Email` | `decision_maker_email` (strip `~`) |
| `Lead - Website` | `https://<domain>` |
| `Lead - Country` | `country` |
| `Lead - Lead Source` | `Cold Outreach` (constant) |
| `Lead - Status` | mapped from `status`: `new`/`enriched` → `Open - Not Contacted`; `drafted`/`sent` → `Working - Contacted`; `replied`/`booked` → `Qualified`; `nurture` → `Open - Not Contacted` |
| `Lead - Description` | `fit_notes; notes` |

### Step 3 — Special handling

- **Strip `~` from guessed emails.** All three CRMs reject the prefix as invalid syntax. Surface the count of guessed emails in the report so the user knows which contacts need verification post-import.
- **Empty email rows:** Salesforce accepts; HubSpot warns; Pipedrive accepts. Include them — let the user filter in the CRM.
- **`[Unknown]` Last Name** is a Salesforce-only fallback. HubSpot/Pipedrive tolerate empty last names.

### Step 4 — Write the file

Path: `data/exports/<format>-<YYYYMMDD>-<HHMM>.csv`

Create `data/exports/` if it doesn't exist. UTF-8 without BOM. RFC-4180 quoting (quote any cell with `,` / `"` / `\n`). LF or CRLF line endings — all three CRMs accept both.

**Atomic write** via temp + rename.

### Step 5 — Report

```
Exported: 38 rows  →  data/exports/hubspot-20260527-1430.csv
Filtered: status ∈ {new,enriched,drafted,sent,replied,booked,nurture}, all ICPs

Format-specific notes:
  - 14 rows have guessed emails (~ prefix). The prefix was stripped for HubSpot compatibility.
    ⚠ These should be verified before sending campaigns from HubSpot.
  - Lifecycle Stage mapping applied: 22 Lead, 11 MQL, 5 SQL.

Upload via HubSpot → Contacts → Import → choose this file.
```

## Hard rules

- **Strip `~` from emails** in all formats — CRMs reject the prefix.
- **Salesforce requires Last Name and Company.** Use `[Unknown]` for missing last names; refuse to export the row entirely if `company` is empty (count as skipped).
- **Atomic write.** No partial exports.
- **No CRM API calls.** This is file output only — the user uploads to the CRM themselves.
- **Don't strip the `~` from `decision_maker_email` in `leads.csv`.** Only strip in the exported file. The plugin's source of truth keeps the guess marker.
