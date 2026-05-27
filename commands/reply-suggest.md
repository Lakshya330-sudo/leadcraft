---
description: Suggest a reply to an incoming message from a lead. Classifies the reply, drafts 2 variants, updates state.
argument-hint: "<id>"
---

# /reply-suggest

The lead replied. This command classifies what kind of reply it is, drafts two response variants (short + slightly-longer), and updates the lead's state to match.

**Read `CLAUDE.md` first.** Load:

- `outreach-tracking` — reply classification table (§4), state machine (§1)
- `email-personalization` — structure, hooks-don't-apply-here, length, deliverability rules
- `icp-management` — `value_props` and `signature_block` for the reply draft

## Arguments

- `<id>` (required) — row id of the lead who replied

## Run sequence

### Step 1 — Read context

1. Find row `<id>` in `data/leads.csv`. Stop with nearest-5 list on miss.
2. Read full event history for the lead from `data/outreach.json[<id>]`. Stop if there's no prior `sent` or `follow-up` — tell the user "I don't see a sent message for this lead; did you mean a different id?"
3. Read prior drafts in `data/drafts/<id>-*.eml` for context on what *you* said.
4. Read active ICP for `value_props` and `signature_block`.

### Step 2 — Get the incoming reply

Use `AskUserQuestion` to choose how the user will share the message:

```
Question: "Paste the reply you received — or describe it if it's long."
Header: "Reply input"
Options:
  - I'll paste the full message (Recommended)
  - I'll summarize what they said
```

If "paste the full message", instruct: `Paste the message body now (one or more lines). Send "END" on its own line when done.`

If "summarize", ask: `Give me the gist in 1-3 sentences.`

Read until the sentinel or until the user's next message.

### Step 3 — Classify the reply

Apply the table from `outreach-tracking` §4. Pick exactly one class:

| Class | Signals to look for |
|---|---|
| **Interested-warm** | Asks a specific question, wants a call/Loom, requests pricing, "tell me more" with specifics |
| **Interested-cold** | "Send me more info", "circle back next quarter", general curiosity without commitment |
| **Objection** | "We already have someone", "Not in budget", "Wrong fit", "We're building this in-house" |
| **Not-now** | "Maybe later", "After our launch", "Q3 timing", explicit future date |
| **Wrong-person** | "I'm not the one — talk to Sarah", forwarded a name, "you want our CTO" |
| **Unsubscribe** | "Remove me", "Don't contact again", "Stop", "Please unsubscribe" |
| **Auto-reply** | OOO templates, vacation responders, "I'll be back on X" |

Echo the classification to the user with one-sentence reasoning before drafting.

### Step 4 — Handle special classes (short-circuit before drafting)

**Unsubscribe** → do NOT draft a reply. Confirm to the user, then:

1. Append event `{kind: "lost", at: today, channel: "email", notes: "opt-out"}` to `outreach.json`.
2. Update row: `status=lost`, append `notes: opt-out (do not re-contact)`.
3. Report: `Marked row <id> as lost (opt-out). No reply will be drafted. Do not contact this lead again.`

**Auto-reply** → no status change. Append event `{kind: "auto-reply", at: today, channel: "email", notes: "<return date if mentioned>"}`. Suggest a date to retry. Stop.

**Wrong-person** → see Step 5 special handling.

### Step 5 — Draft reply variants

For all other classes, generate **two variants**: short (1-2 sentences) and slightly-longer (3-5 sentences). Each variant has its own tone per class:

#### Interested-warm

- **Short:** Answer their question/request in one line + propose specific next step (calendar link OK now — they asked).
- **Long:** Same + one piece of relevant context (case study sentence, similar work, concrete deliverable). Still ≤ 80 words.

#### Interested-cold

- **Short:** Send the requested asset (or describe what you'll send) + one concrete deliverable + soft check-in question.
- **Long:** Same + one specific example of value tied to their context.

#### Objection

- **Short:** Acknowledge the objection without arguing + offer one specific re-framing or alternative. End: "no pressure, just one thought".
- **Long:** Same + cite a comparable case briefly. Never re-pitch the original offer they just declined.

#### Not-now

- **Short:** "Makes sense — mind if I check back in <stated timeframe>?" Capture the timeframe in `notes`.
- **Long:** Same + offer one useful thing in the interim (resource, intro, async write-up).

#### Wrong-person

- **Short:** Thank them + ask: "Mind a quick intro to <name>, or should I reach out directly?"
- **Long:** Same + one line on why a warm intro would be specifically helpful here.
- **Plus side-effect:** prompt the user to update `decision_maker_*` on the row with the new name (offer to run `/find-decision-maker <id>` to refresh from web).

### Step 6 — Display both variants

Echo to the user side by side:

```
Reply classification: Interested-warm
Reason: They asked specifically about pricing and timeline.

Variant A (short, 38 words):
─────────────────────────
Hi Sarah,
Glad it landed. For an Acme-sized migration I'd ballpark 2-3 weeks at $X. Free 30-min call this Thursday or Friday afternoon to scope?
— Lakshya

Variant B (longer, 71 words):
─────────────────────────
Hi Sarah,
Glad it landed. For an Acme-sized migration (~150 page routes from what I saw) I'd ballpark 2-3 weeks at $X — fixed-scope, not retainer. Did similar for <peer company> in March; happy to share the before/after Lighthouse if useful.
Free 30 min Thursday or Friday afternoon to scope it together?
— Lakshya
Freelance React/Next.js — calendly.com/lakshya

Which variant? (A / B / blend / rewrite)
```

Use `AskUserQuestion` for the choice.

### Step 7 — Save the chosen variant

If the user picks A, B, or "blend" (which means take the best of both — generate a hybrid):

1. Write the chosen draft to `data/drafts/<id>-<YYYYMMDD>-reply.eml`.
2. Run the deliverability checklist (`email-personalization` §5) — same gates apply.
3. Append event `{kind: "reply-draft", at: today, channel: "email", file: "<path>", notes: "<class>"}` to `outreach.json`.
4. Update row's `status` to `replied` (if not already there).
5. Regenerate xlsx.

If the user picks "rewrite", ask what to change and regenerate both variants.

### Step 8 — Final report

```
Drafted reply: data/drafts/12-20260601-reply.eml  (variant A)
Class:         Interested-warm
Status:        sent → replied
Note in log:   Interested-warm

After sending the reply, log next steps:
  /track-outreach 12 booked    (if they confirm the call)
  /track-outreach 12 nurture   (if they go quiet again)
```

## Hard rules

- **Never draft a reply to "unsubscribe"** — only confirm and mark `lost`.
- **No re-pitching after objection.** Acknowledge + re-frame, don't argue.
- **Capture the timeframe** for `not-now` in `notes` so future-you knows when to revisit.
- **Always classify before drafting** — show the user the class so they can correct it before you waste tokens.
- **Deliverability gates apply to replies too** — no AI tells, no spam triggers, no 200-word essays.
