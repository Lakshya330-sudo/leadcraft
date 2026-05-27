---
description: Log a status change for a lead — sent, opened, replied, booked, lost, nurture
argument-hint: "<id> <status> [\"note\"]"
---

# /track-outreach

The way you tell the plugin "I sent that email", "they replied", "the call's booked". Updates both `data/outreach.json` (event log) and `data/leads.csv` (current status) atomically.

**Read `CLAUDE.md` first.** Load:

- `outreach-tracking` — status state machine (§1), JSON schema (§2), coordination rules (§7)
- `xlsx-output` — for post-write regen

## Arguments

```
/track-outreach <id> <status> [note]
```

- `<id>` (required) — integer row id
- `<status>` (required) — one of: `sent`, `opened`, `replied`, `booked`, `lost`, `nurture`
- `[note]` (optional, quoted if it contains spaces) — appended to the event's `notes` field, ≤200 chars

## Run sequence

### Step 1 — Validate inputs

1. Parse `<id>` as integer. Find the row in `data/leads.csv`. If not found, list 5 nearest ids and stop.
2. Validate `<status>` against the enum above. On miss, list valid values and stop.
3. If a note was provided, strip leading/trailing whitespace, replace internal newlines with spaces, cap at 200 chars.

### Step 2 — Validate the transition

Read the row's current `status`. Check against the transition table in `outreach-tracking` §1.

**On invalid transition**, refuse with a helpful message. Examples:

- `new → sent`: `Row <id> hasn't been drafted yet. Run /write-email <id> first, then /track-outreach <id> sent.`
- `drafted → replied`: `Row <id> is at 'drafted' — did you send it? Run /track-outreach <id> sent first.`
- `booked → sent`: `Row <id> is already booked. Re-engagement starts with /track-outreach <id> replied.`

Stop on invalid transitions — never force them.

### Step 3 — Build the event

Construct an event object per `outreach-tracking` §2:

```json
{
  "kind":     "<status>",
  "at":       "<YYYY-MM-DD>",
  "channel":  "email",
  "notes":    "<note or empty string>"
}
```

`channel` defaults to `email`. (For LinkedIn touches, use `/draft-linkedin` which writes a `linkedin-dm` event directly; this command stays on email.)

### Step 4 — Append to outreach.json (atomic)

1. Read `data/outreach.json` (create as `{}` if missing).
2. Bootstrap the lead's array: `data[<id>] = data[<id>] ?? []`.
3. Append the event.
4. Sort top-level keys numerically.
5. Pretty-print with 2-space indent.
6. Write to `data/outreach.json.tmp`, rename to `data/outreach.json`.

### Step 5 — Update leads.csv (atomic)

Update row `<id>`:

- `status` = the new status (from the transition table — for `track-outreach` it's always the same as the event kind).
- `last_contacted_at` = today, only if `<status>` ∈ {`sent`} (replies, booking, etc. don't bump this field — it tracks *outbound* touches).

Atomic write: `data/leads.csv.tmp` → rename. Regenerate `data/leads.xlsx` (best-effort).

### Step 6 — Report

```
Tracked: row 12 — sent (channel: email)
  Status: drafted → sent
  Event log now has 2 events for this lead.
  last_contacted_at: 2026-05-27

Next steps:
  - Day 3 bump:    /follow-up 12 --day=3
  - Got a reply?:  /reply-suggest 12
```

If status is `booked`, congratulate briefly and note the engagement cycle is closed:

```
Tracked: row 12 — booked 🎉
  This engagement cycle is closed for row 12. Run /lead-stats for pipeline health.
```

If status is `lost` or `nurture`, suggest the re-engagement path:

```
Tracked: row 12 — nurture
  notes: "asked to revisit in Q3"
  Set yourself a reminder; come back via /follow-up 12 --day=... later, or
  search `status=nurture` in data/leads.csv to bulk-review next quarter.
```

## Hard rules

- **Validate transition before writing.** Never log an event that puts the lead in an impossible state.
- **Atomic both writes.** If `leads.csv` write fails after `outreach.json` succeeded, surface the partial state loudly — don't silently leave inconsistent files.
- **Never edit prior events.** Corrections are new events with `notes` explaining the correction.
- **Note ≤ 200 chars, single line.** Truncate with `…` if longer, never spill to a second line.
