---
description: Draft a personalized cold email for one lead and save it to data/drafts/
argument-hint: "<id> [--variant=intro|value|casual]"
---

# /write-email

**Read `CLAUDE.md` at the project root first** — it defines the data contracts and the **never-send** rule (drafts only, always). Then load these skills:

- `email-personalization` — structure, length caps, hook quality bar, deliverability checklist, AI-tells to strip
- `icp-management` — to read the active ICP's `value_props` and `signature_block`

## Arguments

Parse `$ARGUMENTS`:

- `<id>` (required) — integer matching a row in `data/leads.csv`
- `--variant=<intro|value|casual>` — picks template; default `intro`

## Run sequence

### Step 1 — Read the lead row

1. Read `data/leads.csv`. Find the row with matching `id`.
2. If not found, list the closest 5 ids and stop.
3. Read `data/icps/_active.txt` → slug → `data/icps/<slug>.json` for `value_props` and `signature_block`.

### Step 2 — Enrichment gate

The intro variant requires real content in `fit_notes` AND a real `decision_maker_name`.

- If `fit_notes` is empty → tell the user `Row <id> has no fit_notes — run \`/enrich-lead <id>\` first, then retry.` Stop.
- If `decision_maker_name` is empty AND `--variant != casual` → tell the user `No decision-maker on row <id> — run \`/enrich-lead <id>\` first, or pass \`--variant=casual\` to skip personalized greeting.` Stop.
- If `decision_maker_email` is empty or prefixed `~` (guessed) → warn but continue. The `.eml`'s `To:` will be `TODO: confirm <best-guess>@<domain>`.

### Step 3 — Pick the template

| `--variant` | Template file | Conditions |
|---|---|---|
| `intro` (default) | `templates/email-cold-intro.md` | Requires fit_notes + decision_maker_name |
| `value` | `templates/email-cold-value.md` | OK when fit_notes is thin but pain is industry-broad |
| `casual` | `templates/email-cold-casual.md` | Only if `size_hint` ∈ {`solo`, `2-10`} AND `decision_maker_title` doesn't contain "VP" or "Head of" — else fall back to `intro` and tell the user |

Read the template file to load its subject patterns, body skeleton, and per-variant hard rules.

### Step 4 — Compose

Working from the template's body skeleton and `email-personalization` §§ 1-2 (structure + hook quality bar):

1. **Hook** — derive ONE sentence from `fit_notes`. Apply specificity test, citation test, flattery filter (§2). If the only available hook fails any test, abort with `Row <id>'s fit_notes won't produce a clean hook — re-enrich or pass --variant=value.`
2. **Relevance** — pick the ICP `value_prop` most tied to the hook's underlying pain. If multiple fit, choose the one with the most concrete outcome.
3. **Ask** — from §7 decision tree, matched to `decision_maker_title` and company `size_hint`.
4. **CTA** — single closing question, never a calendar link in the first email (§7).
5. **Subject** — pick ONE pattern from the template's subject section (§3 caps apply — 60 chars).
6. **Signature** — from active ICP's `signature_block` (skip for `casual` variant).

### Step 5 — Self-check against the deliverability checklist

Run every box in `email-personalization` §5 + §9:

- [ ] Subject ≤ 60 chars
- [ ] Body ≤ 120 words (cold-casual: ≤ 80; follow-ups: their own caps)
- [ ] No spam-trigger phrases
- [ ] No images, ≤ 1 link
- [ ] No more than 2 sentences start with "I"
- [ ] No `Dear <name>,`
- [ ] No AI tells from §6 ("hope this finds you well", "I wanted to reach out", "leverage", "synergy", "looking forward to hearing from you", "best regards")
- [ ] Hook passes specificity + citation tests

If anything fails, **rewrite until it passes** — don't ship a draft that fails any test.

### Step 6 — Write the `.eml`

Path: `data/drafts/<id>-<YYYYMMDD>.eml`

If a draft already exists at that path (re-running today), append `-<HHMM>` to the filename.

**Format** (RFC-5322 plaintext, no MIME multipart):

```
To: <decision_maker_email or "TODO: confirm <best-guess>@<domain>">
From: <leave blank — user fills from their mail client>
Subject: <subject_line>
Date: <today RFC-2822, e.g. "Wed, 27 May 2026 12:00:00 +0000">
X-Lead-Id: <id>
X-Lead-Variant: <variant>

<body>

<signature>
```

Use the `Write` tool. UTF-8 without BOM.

### Step 7 — Update the lead row

Edit `data/leads.csv`:

- Set `status=drafted` (only if current status is `new` or `enriched`; do not downgrade from `sent`/`replied`/`booked`).
- Append to `notes`: `drafted v<variant> <YYYY-MM-DD>` separated by `; ` if notes already has content.

Regenerate `data/leads.xlsx` via the `xlsx-output` skill (best-effort, don't block).

### Step 8 — Report

Echo to the user:

```
Drafted: data/drafts/12-20260527.eml  (variant: intro)
Subject: Acme — still on Pages Router?
Body:    67 words, 380 chars
Hook:    "Noticed you're hiring two frontend engineers on Greenhouse — and the careers page is still on Pages Router."
To:      sarah@acme.com  ✅ (or "TODO: confirm — best guess sarah@acme.com")

Open it, tweak if needed, send from your own mail client.
After you send: /track-outreach 12 sent
```

If the To: field is a guess, surface this loudly:

```
⚠ decision_maker_email is a guess (prefixed ~). Verify before sending:
  /verify-emails --ids=12
  Or check the company /contact page: <contact_page_url>
```

## Hard rules (reminders from CLAUDE.md)

- **Never send.** File output only. Never call SMTP, Gmail API, or any mail-sending tool.
- **Never invent.** If `fit_notes`, `decision_maker_name`, or `value_props` are missing, surface the gap — don't paper over with generic copy.
- **Always pass the deliverability checklist before saving.** A failing draft is worse than no draft.
