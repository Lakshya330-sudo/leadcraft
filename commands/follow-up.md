---
description: Generate a follow-up or break-up email draft for a sent lead
argument-hint: "<id> [--day=3|7|14|breakup] [--auto]"
---

# /follow-up

Drafts the next touch for a lead at `status=sent` with no reply. Picks the right template based on days since last touch, refuses to draft if the lead is no longer in a no-reply state, and adds a `follow-up` event to `outreach.json`.

**Read `CLAUDE.md` first.** Load:

- `outreach-tracking` — refuse-conditions (§3), event log schema, days-since-last-touch calc
- `email-personalization` — same structure/deliverability rules carry over, plus the variant-specific hard rules in each follow-up template
- `xlsx-output` — for post-write regen

## Arguments

- `<id>` (required) — row id
- `--day=<3|7|14|breakup>` — which template to use. Default: auto-pick from days-since-last-touch.
- `--auto` — pick `--day` automatically; no confirmation prompt

## Auto-pick rule (when `--day` not supplied)

Compute days since the most recent `sent` or `follow-up` event in `outreach.json[id]`:

| Days | Template |
|---|---|
| 0–2 | Refuse — too early; suggest a target date. |
| 3–6 | `--day=3` → `templates/email-follow-up-d3.md` |
| 7–13 | `--day=7` → `templates/email-follow-up-d7.md` |
| 14+ | `--day=breakup` → `templates/email-break-up.md` |

## Run sequence

### Step 1 — Read context

1. Find row `<id>` in `data/leads.csv`. Stop with nearest-5 list on miss.
2. Read `data/outreach.json[<id>]` event history. Stop if no events for this lead → tell the user they haven't sent anything yet.
3. Read active ICP for `signature_block`.
4. Read prior drafts in `data/drafts/<id>-*.eml` — needed to **avoid repeating the v1 angle** (the day-3 / day-7 templates require a *different* angle).

### Step 2 — Refuse-conditions (per outreach-tracking §3)

Refuse and explain if any are true:

- Row's `status` is `replied`, `booked`, `lost`, or `nurture` → the lead isn't in no-reply state. Suggest `/reply-suggest <id>` if status is `replied`, otherwise no action.
- Days-since-last-touch < the requested `--day` value (auto-picked or explicit). Tell the user "wait until <target date>".
- All three follow-up variants are already in the event log (`day=3`, `day=7`, `breakup`) → sequence exhausted. Suggest `/track-outreach <id> lost` or `nurture`.

### Step 3 — Pick template + read prior content

Map `--day` to template file:

| `--day` | Template |
|---|---|
| `3` | `templates/email-follow-up-d3.md` |
| `7` | `templates/email-follow-up-d7.md` |
| `14` or `breakup` | `templates/email-break-up.md` |

Read the v1 draft (`data/drafts/<id>-<earliest-date>.eml`) so the new draft uses a **different angle**. This is the template's hard rule, not optional.

### Step 4 — Compose

Apply the template's structure + `email-personalization` rules:

- **Day 3:** same thread (`Re:` on the original subject). 40-60 word body. One new value angle. Soften the ask ("worth a brief Loom *even if timing isn't right*").
- **Day 7:** new thread, new subject. 70-100 words. New angle MUST be a measurable observation (Lighthouse score, job-board count, public commit, launch date). Reference v1 lightly or not at all.
- **Breakup:** 30-50 words. No guilt-trip. One soft re-open line. End-of-sequence.

Run the deliverability checklist (`email-personalization` §5 + §9) before saving — same gates as `/write-email`.

### Step 5 — Write the `.eml`

Path: `data/drafts/<id>-<YYYYMMDD>-followup.eml` (day 3 or 7) or `data/drafts/<id>-<YYYYMMDD>-breakup.eml` (day 14).

If a follow-up file for today already exists, append `-<HHMM>`.

For **day 3**: include an `In-Reply-To` header pointing at a placeholder of the original send (the user can fill the real Message-ID from their sent folder, or just hit "Reply" on their original sent mail):

```
To: <decision_maker_email>
Subject: Re: <original_subject>
In-Reply-To: <FILL: paste original Message-ID or just hit Reply on your sent email>
X-Lead-Id: <id>
X-Lead-Followup-Day: 3

<body>
```

For **day 7** and **breakup**: new thread, new subject, no `In-Reply-To`.

### Step 6 — Log the event

Append a `follow-up` event (or `breakup` as kind=`follow-up` with `day=14`) to `outreach.json[id]`:

```json
{
  "kind":    "follow-up",
  "day":     3,
  "at":      "2026-05-30",
  "channel": "email",
  "file":    "data/drafts/12-20260530-followup.eml",
  "notes":   ""
}
```

**Do not change the row's `status`** — follow-ups are events, not status changes (per `outreach-tracking` §1). The row stays at `sent`.

Update `last_contacted_at` to today on the row (the row write is still atomic — same temp-rename pattern as `/track-outreach`). Regenerate xlsx best-effort.

### Step 7 — Report

```
Drafted follow-up: data/drafts/12-20260530-followup.eml  (day 3, same thread)
Subject: Re: Acme — still on Pages Router?
Body:    47 words
New angle: "App Router unlocks RSC, usually shaves 20-30% off bundle size."

Logged as event #3 in outreach.json. Status unchanged (still 'sent').

Open the draft, reply on your sent thread, fire away.
After sending:  (status stays 'sent' — no action needed)
Got a reply?:   /reply-suggest 12
```

## Hard rules

- **Refuse if the lead has moved past `sent`.** Don't follow up on closed leads.
- **Day-3 must use a different angle from v1.** The template enforces this; the command must read v1 to verify.
- **Day-7 starts a new thread**, not a reply. Different subject, different angle.
- **Break-up is the last touch.** After it, manually `/track-outreach <id> lost` or `nurture`.
- **Status stays `sent`** through all follow-ups — only `/track-outreach` moves it.
- **Atomic writes** for outreach.json and leads.csv.
