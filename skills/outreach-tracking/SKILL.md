---
name: outreach-tracking
description: Status state machine, event log schema, and follow-up cadence rules for the leads pipeline. Load whenever `/track-outreach`, `/follow-up`, `/reply-suggest`, or any command reads/writes `data/outreach.json` or mutates a row's `status` field.
---

# Outreach Tracking

`data/leads.csv` has one **current status per lead** in its `status` column. `data/outreach.json` is the **append-only event log** that tells you how the lead got there and what to do next.

Both are sources of truth — but for different questions:

| Question | Read from |
|---|---|
| "What's the state of lead N right now?" | `leads.csv.status` |
| "When was lead N first sent? Replied?" | `outreach.json[N][*]` |
| "How long has lead N been sitting at `sent`?" | latest event in `outreach.json[N]` |

## 1. Status state machine

The `status` column in `leads.csv` is always one of these:

```
new → enriched → drafted → sent ──┬─→ opened
                                  ├─→ replied ──┬─→ booked
                                  │             ├─→ lost
                                  │             └─→ nurture
                                  └─(no reply, time-based)─→ (still "sent" — follow-ups are events, not status)
```

### Valid transitions

| From | To | Triggered by |
|---|---|---|
| `new` | `enriched` | `/enrich-lead` |
| `new`, `enriched` | `drafted` | `/write-email` |
| `drafted` | `sent` | `/track-outreach <id> sent` |
| `sent` | `opened` | `/track-outreach <id> opened` (optional, manual — most users skip) |
| `sent`, `opened` | `replied` | `/track-outreach <id> replied` |
| `replied` | `booked` | `/track-outreach <id> booked` |
| `replied`, `sent`, `opened` | `lost` | `/track-outreach <id> lost` |
| `replied`, `sent`, `opened` | `nurture` | `/track-outreach <id> nurture` |
| `lost`, `nurture` | `replied` | re-engagement (lead replied months later) |

### Invalid transitions (refuse and surface)

- `new` → `sent` (must enrich + draft first)
- `drafted` → `replied` (must mark sent first)
- `booked` → anything except `lost` (closed-won is terminal for this engagement cycle)
- Any → `drafted` going backward (use `/write-email --refetch` instead, doesn't touch status)

**`/track-outreach` validates the transition** before writing. If invalid, it tells the user the missing intermediate step.

### `status` vs follow-up events

Follow-ups do **not** change `status`. A lead at `sent` who got a day-3 bump is still `sent`. The fact of the bump lives in `outreach.json` as an event with `kind: follow-up`.

This matters because `/lead-stats` answers "how many sent emails are still open?" by counting `status=sent`, not by counting first-send events.

## 2. `data/outreach.json` schema

A single JSON object. Keys are stringified `id` from `leads.csv`. Values are append-only arrays of event objects, ordered oldest-first.

```json
{
  "12": [
    {
      "kind":      "draft",
      "variant":   "intro",
      "at":        "2026-05-27",
      "channel":   "email",
      "file":      "data/drafts/12-20260527.eml",
      "notes":     ""
    },
    {
      "kind":      "sent",
      "at":        "2026-05-27",
      "channel":   "email",
      "notes":     "from gmail web"
    },
    {
      "kind":      "follow-up",
      "day":       3,
      "at":        "2026-05-30",
      "channel":   "email",
      "file":      "data/drafts/12-20260530-followup.eml",
      "notes":     ""
    },
    {
      "kind":      "replied",
      "at":        "2026-06-01",
      "channel":   "email",
      "notes":     "interested, asked for pricing"
    }
  ]
}
```

### Event `kind` enum

| kind | Meaning | Required fields | Optional |
|---|---|---|---|
| `draft` | A draft was written | `at`, `channel`, `variant`, `file` | `notes` |
| `sent` | User sent the message | `at`, `channel` | `notes` |
| `opened` | User saw an open notification | `at`, `channel` | `notes` |
| `follow-up` | A follow-up draft was written | `at`, `channel`, `day`, `file` | `notes` |
| `replied` | Lead replied | `at`, `channel` | `notes` (paste reply gist here) |
| `booked` | Meeting / call booked | `at`, `channel` | `notes` (when, where) |
| `lost` | Closed not-interested or dead | `at`, `channel` | `notes` (why if known) |
| `nurture` | Park for later re-engagement | `at`, `channel` | `notes` (when to revisit) |
| `linkedin-dm` | LinkedIn DM drafted/sent | `at`, `channel="linkedin"`, `file` (if drafted) | `notes` |
| `reply-draft` | A reply suggestion was drafted | `at`, `channel`, `file` | `notes` |

### Channel enum

`email`, `linkedin`, `twitter`, `phone`, `other`. Default `email`.

### Field rules

- `at` is `YYYY-MM-DD` (no time of day — keep it simple, the order is preserved by array position).
- Events are **append-only**. Never edit or delete events; if a status was logged in error, append a corrective event with `notes: "previous <kind> logged in error"`.
- `notes` is free-text, ≤ 200 chars, single-line (no newlines — escape them in JSON).

## 3. Follow-up cadence

Default cadence after `sent` with no reply:

| Day since last touch | Action | Template |
|---|---|---|
| Day 3 | Bump on same thread, new angle | `templates/email-follow-up-d3.md` |
| Day 7 | Re-frame, new thread, new subject | `templates/email-follow-up-d7.md` |
| Day 14 | Break-up | `templates/email-break-up.md` |
| After day 14 | Stop. Mark `lost` or `nurture`. | — |

These intervals are read from `data/config.json` `follow_up_days: [3, 7, 14]` if present, else defaults above.

### "Days since last touch" calculation

Find the most recent event in `outreach.json[id]` where `kind` ∈ {`sent`, `follow-up`}. Subtract its `at` from today.

### When to skip a follow-up

`/follow-up` refuses to draft if:

- Latest event is `replied`, `booked`, `lost`, or `nurture` — the lead is no longer in the no-reply state.
- Days since last touch < the requested day (e.g. asking for `--day=7` only 4 days after send).
- The full sequence has run (already have `follow-up day=3`, `day=7`, and `breakup` in the log).

In each case, refuse and tell the user why.

## 4. Reply classification (`/reply-suggest`)

When the user pastes an incoming reply, classify before drafting:

| Class | Signal | Recommended action |
|---|---|---|
| **Interested-warm** | Asks a question, wants a call, requests pricing | Draft enthusiastic, specific reply. Move to `replied`. |
| **Interested-cold** | "Send more info" / "circle back next quarter" | Draft short reply with one concrete deliverable, set follow-up reminder. Move to `replied`. |
| **Objection** | "We already have someone" / "Not in budget" / "Wrong fit" | Draft a graceful response acknowledging objection + soft re-open path. Move to `replied` → `nurture` likely. |
| **Not-now** | "Maybe later" / "Q3 timing" / "After our launch" | Draft a 1-line acknowledgment + ask permission to follow up at the stated time. Move to `replied` → `nurture`. |
| **Wrong-person** | "I'm not the one — talk to <name>" | Draft thank-you + ask for warm intro. Update `decision_maker_*` on the row with the new name. |
| **Unsubscribe** | "Remove me" / "Don't contact again" / "Stop" | Do NOT draft a reply. Confirm to user + immediately move to `lost`. Add `notes: opt-out` to the row. |
| **Auto-reply** | Out-of-office, vacation responder | No status change. Add `auto-reply` event with `notes: <return date>` to outreach.json. Suggest re-sending after return date. |

Each class has a different draft tone and a different status outcome — the skill enforces both.

## 5. `/lead-stats` derivations

For the stats command (Phase 6), here are the derivations to use:

- **Funnel counts:** count rows by `status` value.
- **Reply rate:** count `replied` events / count `sent` events (across all leads).
- **Booked rate:** count `booked` events / count `sent` events.
- **Median time-to-reply:** for each lead with `sent` and `replied` events, compute `replied.at - sent.at`. Take the median.
- **Stalled leads:** `status=sent` AND days-since-last-touch ≥ 10. Suggest `/follow-up <id>`.

## 6. File-write rules

- **Atomic writes:** `data/outreach.json.tmp` → rename to `data/outreach.json`.
- **Pretty-print** with 2-space indent so the file is human-diffable in git.
- **Top-level keys are strings** (`"12"`, not `12`) so JSON parsing is portable across implementations.
- **Bootstrap:** if `outreach.json` doesn't exist, create it with `{}` on first event.
- **Sort keys** numerically (`"1", "2", "12"`, not lexicographically `"1", "12", "2"`) when writing — easier to scan.

## 7. Coordination with `leads.csv`

Every event-write to `outreach.json` is paired with a row-write to `leads.csv`:

1. Validate the transition is legal (per §1).
2. Append the event to `outreach.json[id]`.
3. Update `leads.csv` row `<id>`:
   - `status` = new status (per §1 transitions, not the event kind — they differ for `follow-up`, `draft`, etc. which leave status alone).
   - `last_contacted_at` = today if event kind is in {`sent`, `follow-up`, `linkedin-dm`, `reply-draft`}.
4. Regenerate `data/leads.xlsx` (best-effort via `xlsx-output`).

Both writes are atomic. If either fails, surface the error — do not leave a partial state where `outreach.json` has the event but the row didn't update.
