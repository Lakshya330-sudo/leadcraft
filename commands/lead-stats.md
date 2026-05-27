---
description: Pipeline snapshot — counts per status, reply rate, time-to-reply, stalled leads
argument-hint: "[--icp=<slug>] [--since=YYYY-MM-DD]"
---

# /lead-stats

Read-only pipeline dashboard. Reports funnel counts, conversion rates, median time-to-reply, top performers, and stalled leads needing follow-up.

**Read `CLAUDE.md` first.** Load `outreach-tracking` — §5 has the derivation formulas.

## Arguments

- `--icp=<slug>` — restrict to one ICP. Default: all.
- `--since=YYYY-MM-DD` — only count events on or after this date. Default: all-time.

## Run sequence

### Step 1 — Read context

1. Read `data/leads.csv` and `data/outreach.json` (treat as `{}` if missing).
2. Apply `--icp` filter to rows.
3. Apply `--since` filter to events (rows are unfiltered — a row qualifies as long as it exists; events filter sets which events count for rates).

### Step 2 — Funnel counts

Count rows by `status` value:

```
status      count
new         12
enriched     8
drafted      4
sent        15
replied      6
booked       2
nurture      3
lost         5
TOTAL       55
```

### Step 3 — Conversion rates

Per `outreach-tracking` §5:

- **Reply rate** = `count(replied events) / count(sent events)`
- **Booked rate** = `count(booked events) / count(sent events)`
- **Reply → booked** = `count(booked events) / count(replied events)`

Report with both percentage and raw counts so the user can sanity-check (small denominators are noisy).

### Step 4 — Median time-to-reply

For each lead with both a `sent` and a `replied` event, compute `(replied.at - first_sent.at)` in days. Take the median.

If < 3 leads have both events, report `n/a (need ≥3 reply samples)` instead of a number — medians on 1-2 samples are misleading.

### Step 5 — Stalled leads

Rows where `status = sent` AND days-since-last-touch ≥ 10 (last-touch = most recent `sent` or `follow-up` event).

List up to 10. Sort by oldest-last-touch first.

### Step 6 — Top performers by ICP

If multiple ICPs exist, show booked count per ICP.

### Step 7 — Data-quality warnings

Count rows that fail basic hygiene:

- `decision_maker_email` empty
- `fit_score` empty (never qualified)
- `fit_notes` empty
- Emails marked `email-mx-missing` in `notes` (from `/verify-emails`)

### Step 8 — Output

```
📊 Pipeline Stats  (all ICPs, all-time)

Funnel:
  new        ████████████  12
  enriched   ████████       8
  drafted    ████           4
  sent       ███████████████ 15
  replied    ██████          6
  booked     ██              2
  nurture    ███             3
  lost       █████           5
  ────────────────────────────────
  total                     55

Conversion:
  sent → replied:    40.0%  (6 / 15)
  sent → booked:     13.3%  (2 / 15)
  replied → booked:  33.3%  (2 / 6)

Median time to reply:  3 days  (n=6)

⏰ Stalled leads (status=sent, no touch in 10+ days):
  id  company        last touched  days
  12  Acme Inc       2026-05-12    15
  18  Beta Co        2026-05-14    13
  23  Gamma Labs     2026-05-15    12
  → Run /follow-up <id> on these.

🏆 Top ICPs by booked:
  react-saas:        2 booked (62% of pipeline)
  brand-agencies:    0 booked (38% of pipeline)

⚠ Data quality:
  Missing decision_maker_email:   8 rows  → /enrich-lead or /find-decision-maker
  Never qualified (fit_score=""): 4 rows  → /qualify-leads
  Empty fit_notes:                3 rows  → /enrich-lead
  Bad MX records:                 2 rows  → /enrich-lead --refetch for alternates
```

The ASCII bar chart in the funnel is one block (`█`) per row, capped at 30 to avoid overflow on narrow terminals — scale proportionally if any status exceeds 30.

## Hard rules

- **Read-only.** This command never writes to `leads.csv`, `outreach.json`, or anything else.
- **Honest small samples.** Don't report rates on < 3 samples — say `n/a` instead.
- **Strict definitions** — `sent` event count includes only `kind: sent`, not `kind: follow-up`. Reply rate is per-original-send, not per-touch.
- **All counts and dates honor `--since`** for events; rows are always full population (filtered only by `--icp`).
