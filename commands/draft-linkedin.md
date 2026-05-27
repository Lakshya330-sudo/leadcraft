---
description: Draft a short LinkedIn DM for a lead — 300-char cap, no signature, plus a search URL for manual sending
argument-hint: "<id>"
---

# /draft-linkedin

Some leads are easier to reach on LinkedIn than email — small companies, founders, anyone whose email is locked behind a contact form. This drafts a brutally-short DM and gives you the LinkedIn search URL to find and message them manually.

**Read `CLAUDE.md` first** — especially the LinkedIn-never-scrape rule. Load:

- `email-personalization` — most rules carry over (hook quality, AI-tells, no flattery)
- `outreach-tracking` — for logging the `linkedin-dm` event

## Arguments

- `<id>` (required) — row id

## Run sequence

### Step 1 — Read context

1. Find row `<id>` in `data/leads.csv`. Stop with nearest-5 list on miss.
2. If `fit_notes` is empty → tell the user `Row <id> has no fit_notes — run /enrich-lead <id> first.` Stop.
3. If `decision_maker_name` is empty → tell the user `No decision-maker name on row <id> — run /find-decision-maker <id> first.` Stop.
4. Read active ICP for `value_props`.

### Step 2 — Compose the DM (per templates/linkedin-dm.md)

Load the template. Hard caps:

- **300 characters total**, including spaces and punctuation. Count before saving.
- **First 80 characters must contain the hook** — that's the mobile notification preview.
- **No signature.** No links. **One question** ending with `?`.

Structure (three sentences):

```
Hi <first_name> — <hook one line>. <relevance one line>. <question>?
```

Pull:

- **Hook** — from `fit_notes`, same specificity bar as `email-personalization` §2. Cut all flattery.
- **Relevance** — one value prop tied to the hook, phrased as what you *do*, not what you *offer*.
- **Question** — short, low-friction. "Worth a quick async?" / "Open to a 2-min Loom?" / "Mind if I send a quick note about it?"

### Step 3 — Self-check

Before writing the file:

- [ ] Total length ≤ 300 chars
- [ ] First 80 chars contain the hook (not "Hi Sarah — hope you're well")
- [ ] No links
- [ ] No "I'd love to" / "I wanted to reach out" / "Hope you're well"
- [ ] Exactly one `?` at the end
- [ ] No newlines in the message body (LinkedIn DMs are single-blob)

If anything fails, **rewrite** until it passes. Don't ship a 312-char DM.

### Step 4 — Save the draft

Write to `data/drafts/<id>-<YYYYMMDD>-linkedin.md` (markdown, not `.eml` — DMs don't have headers).

Format:

```markdown
# LinkedIn DM for <Company> — <decision_maker_name>

**Char count:** 195 / 300
**Drafted:** 2026-05-27

## Message

Hi Sarah — saw the Acme careers page is still on Pages Router with 2 FE roles open. I migrate Next.js apps to App Router as a 2-3 week fractional thing, fits exactly that gap. Worth a quick async?

## How to send

1. Search for the decision maker on LinkedIn (URL below).
2. Click "Connect" (or "Message" if you're already connected).
3. Paste the message above into the connection note OR the first DM.

## Search URL

https://www.linkedin.com/search/results/people/?keywords=<first_name>%20<last_name>%20<company>&origin=GLOBAL_SEARCH_HEADER

*(Plugin never opens LinkedIn — open this URL in your browser yourself.)*
```

URL-encode the `keywords` parameter properly (spaces → `%20`).

### Step 5 — Log the event

Append to `data/outreach.json[<id>]` (per `outreach-tracking` §2):

```json
{
  "kind":    "linkedin-dm",
  "at":      "2026-05-27",
  "channel": "linkedin",
  "file":    "data/drafts/12-20260527-linkedin.md",
  "notes":   "drafted, awaiting manual send"
}
```

**Do not** change `status` — drafting a LinkedIn DM doesn't move the funnel. When you actually send it, run `/track-outreach <id> sent` (or note manually in `outreach.json`).

Update `last_contacted_at` on the row to today (it tracks any outbound touch). Regenerate xlsx best-effort.

### Step 6 — Report

```
Drafted LinkedIn DM: data/drafts/12-20260527-linkedin.md
Char count:          195 / 300  ✅
Hook:                "saw the Acme careers page is still on Pages Router with 2 FE roles open"
Search URL:          https://www.linkedin.com/search/results/people/?keywords=Sarah%20Chen%20Acme%20Inc

Next:
  1. Open the search URL above in your browser
  2. Find Sarah, click Connect → paste the message
  3. Once sent, /track-outreach 12 sent (channel: linkedin)
```

## Hard rules

- **Never open LinkedIn URLs with WebFetch.** The plugin generates the search URL as text only — the user opens it.
- **300 chars hard cap.** A 301-char DM is a failed draft.
- **No signature, no links** in the DM body.
- **First 80 chars must hold the hook** — mobile preview matters more here than in email.
- **Drafting ≠ sending.** Status doesn't change until `/track-outreach <id> sent`.
