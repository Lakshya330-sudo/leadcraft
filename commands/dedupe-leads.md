---
description: Merge duplicate rows in data/leads.csv by domain or email
argument-hint: "[--by=domain|email] [--dry-run]"
---

# /dedupe-leads

Finds and merges duplicate rows in `data/leads.csv`. Duplicates happen when:

- `/find-clients` ran multiple times with overlapping queries.
- `/import-leads` brought in a CSV that overlaps the existing spreadsheet.
- A company changed name but kept the same domain.

**Read `CLAUDE.md` first.** Load `xlsx-output` for post-write regen.

## Arguments

- `--by=<domain|email>` — dedup key. Default `domain`.
- `--dry-run` — show what would be merged; don't write.

## Run sequence

### Step 1 — Read and group

1. Read `data/leads.csv`. Skip if < 2 rows.
2. Build groups keyed by the normalized `--by` value:
   - `domain`: lowercase, strip protocol, strip `www.`, strip trailing slash and path
   - `email`: lowercase, strip leading `~`, strip surrounding whitespace
3. Skip groups of size 1. The remaining groups are duplicate clusters.

### Step 2 — Choose the survivor per group

Per `outreach-tracking` and the funnel shape, the survivor is the row furthest down the funnel (most engagement). Tiebreakers:

1. **Status rank** (closer-to-booked wins):
   ```
   booked > replied > sent > drafted > enriched > new > nurture > lost
   ```
2. **Highest `fit_score`** if statuses tie.
3. **Most recent `last_enriched_at`** if scores tie.
4. **Lowest `id`** if everything else ties (the original row).

### Step 3 — Merge non-empty cells into the survivor

For every duplicate (non-survivor) row, copy fields into the survivor **only if the survivor's cell is empty**:

| Field | Merge rule |
|---|---|
| `company`, `domain`, `country`, `size_hint`, `contact_page_url`, `description`, `decision_maker_*` | Fill if survivor empty; never overwrite |
| `fit_score` | Take max across the group (the best score we've seen for this entity) |
| `fit_notes` | **Concatenate unique values** with `; ` separator |
| `source_url` | Keep survivor's; append duplicates' to `notes` if useful |
| `status` | Survivor's (already chosen for highest status) |
| `last_contacted_at`, `last_enriched_at` | Take max date across the group |
| `icp_slug` | Survivor's |
| `notes` | Concatenate unique values with `; ` separator |

### Step 4 — Migrate event history in outreach.json

For every duplicate `id` being dropped:

1. If `data/outreach.json[<dup_id>]` has events, **merge them into the survivor's array** sorted by `at` date.
2. Add a synthetic merge event to the survivor: `{kind: "merge", at: today, channel: "system", notes: "merged from id <dup_id>"}`.
3. Remove the duplicate's key from `outreach.json`.

This preserves history when rows collapse.

### Step 5 — Re-id? No

**`id` is stable** (CLAUDE.md §2). The survivor keeps its id, the duplicates' ids are simply removed from the file. Don't compact ids — other systems may reference them in saved drafts, exports, etc.

### Step 6 — Write back (skip if `--dry-run`)

Atomic CSV write + outreach.json write + xlsx regen.

### Step 7 — Report

```
Dedupe by domain: scanned 47 rows, found 4 groups with duplicates.

Group 1: acme.com (2 rows)
  Kept:    id=12  (status=sent, fit_score=95)
  Merged:  id=38  (status=new, fit_score=72)  → its 2 outreach events moved
  Cells filled: country, decision_maker_email (was empty on survivor)

Group 2: beta.co (3 rows)
  Kept:    id=14  (status=drafted, fit_score=88)
  Merged:  id=41, id=52
  fit_notes concatenated; 1 outreach event from id=52 moved.

Group 3: gamma.dev (2 rows)
  Kept:    id=20
  Merged:  id=44

Group 4: delta-software.com (2 rows)
  Kept:    id=29
  Merged:  id=55

After: 47 → 42 rows (5 duplicates removed).
data/leads.csv and data/outreach.json updated atomically. xlsx regenerated.
```

If `--dry-run`, prepend `[dry-run]` and don't write.

## Hard rules

- **Never overwrite a filled cell on the survivor.** Only fill empties.
- **`fit_notes` and `notes` concatenate** with `; ` — duplicate facts are deduped (case-insensitive substring).
- **Migrate outreach events**, don't drop them. Add a `merge` event so history is auditable.
- **`id` is stable** — don't compact.
- **Atomic writes** for both files. Partial state on dedup is bad.
