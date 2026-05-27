---
name: email-personalization
description: Structure, length, hook discipline, and deliverability rules for cold outreach drafts. Load whenever `/write-email`, `/follow-up`, `/draft-linkedin`, or `/reply-suggest` runs.
---

# Email Personalization

The single job of a cold email is to **earn a reply**. Not to inform, not to sell, not to introduce the sender — just earn one short reply. Every rule below serves that.

## 1. The four-part structure (intro variant)

Every cold email is exactly four moves, in order:

| Move | Purpose | Length |
|---|---|---|
| **Hook** | Show you've actually looked at *this* company. Cite a specific fact from `fit_notes`. | 1 sentence |
| **Relevance** | Tie that fact to a pain you solve. Use one `value_prop` from the active ICP. | 1–2 sentences |
| **Ask** | What you want them to do. Low-friction, specific, time-boxed. | 1 sentence |
| **CTA** | A single closing line — link, calendar, or a question. Pick one. | 1 sentence |

**Total body cap: 120 words. Hard.** Drafts over 120 must be cut, not "trimmed later."

## 2. Hook quality bar

The hook makes or breaks the email. Use these tests:

- **Specificity test:** Could this sentence describe a competitor of the target? If yes, it's not personal. Rewrite.
- **Citation test:** Does the hook reference something you could point to on their site, blog, or job post? If not, it's a guess — leave it out.
- **Flattery filter:** Cut "love what you're building", "huge fan", "impressive work", and every adjective that ends in -ly. These are AI tells.

### ✅ Good hooks (reference fit_notes)

> Noticed you're hiring two frontend engineers on Greenhouse — and the careers page still loads on Pages Router.

> Saw the $3.2M seed in TechCrunch last month. The site hasn't been touched since.

> Your Product Hunt launch hit #2 yesterday — congrats. Saw the docs site is still plain markdown though.

### ❌ Bad hooks (generic, fabricated, or flattery)

> ❌ Hope you're doing well!
> ❌ I came across your company and was really impressed by what you're building.
> ❌ I see you're growing fast in the SaaS space.
> ❌ I think your company could benefit from our services.

If `fit_notes` is empty, **do not draft an intro email.** Run `/enrich-lead <id>` first.

## 3. Subject lines

Pick **one** style per draft. Length cap: **60 characters.**

| Style | Pattern | Example |
|---|---|---|
| Question (best reply rate) | `<company> — <specific question>?` | `Acme — still on Pages Router?` |
| Reference | `re: <specific thing they did>` | `re: your seed round` |
| Lowercase casual | `quick one for <name>` | `quick one for sarah` |
| Two-word | `<adjective> <noun>` | `frontend bottleneck` |

**Never use:**
- `Quick question` / `Following up` / `Touching base` — pre-flagged as spam by most filters
- Anything in ALL CAPS
- Emojis (cuts reply rate ~30% in B2B)
- The recipient's full name in the subject

## 4. Variants

`--variant=intro` (default) — the four-part structure above.

`--variant=value` — leads with the value prop instead of the hook. Use when `fit_notes` is weak but the pain is broad.

```
[VALUE PROP — 1 sentence, concrete outcome]
[BRIDGE — why this matters to this kind of company, 1 sentence]
[HOOK — relevance to them specifically, 1 sentence]
[ASK + CTA — 1 sentence combined]
```

`--variant=casual` — peer-to-peer tone, lowercase subject, no signature title. Use when the recipient is a founder of a <10 person company.

```
hey <firstname>,
[HOOK — same rules, but contraction-friendly]
[ASK — direct, no preamble]
[CTA — usually a question]
— <firstname only>
```

## 5. Deliverability checklist

Before writing the file, the draft must pass **all** of these. If any fail, fix before saving.

- [ ] Subject ≤ 60 chars
- [ ] Body ≤ 120 words
- [ ] No spam-trigger phrases: `guarantee`, `risk-free`, `act now`, `limited time`, `click here`, `100% free`, `make money`
- [ ] No more than 1 link in the body (CTA only)
- [ ] No images, no tracking pixels (we draft `.eml` plaintext + optional simple HTML, never with `<img>`)
- [ ] No more than 2 sentences start with "I"
- [ ] No "Dear `<name>`," — use first name, no comma drama. `Hi Sarah,` is fine.
- [ ] First-line preview (first ~90 chars) doesn't repeat the subject

## 6. AI tells to strip

These phrases scream "ChatGPT wrote this" to anyone who reads cold email regularly. Cut them on sight:

| Phrase | Replace with |
|---|---|
| `I hope this email finds you well` | Nothing. Delete. |
| `I wanted to reach out` | Delete the preamble; start with the hook. |
| `In today's fast-paced world` | Delete entire sentence. |
| `Cutting-edge / world-class / state-of-the-art` | A specific noun. |
| `Synergy / leverage / streamline` | The actual thing you do. |
| `Looking forward to hearing from you` | `Worth a quick call?` or delete. |
| `Best regards,` | `—` (em dash) or `Cheers,` |

## 7. The CTA decision tree

What you ask for in the closing line depends on the lead's `status` and the `value_prop`:

| Situation | CTA |
|---|---|
| Specific pain you can fix in <1 week | `Want me to send a 2-min Loom showing how I'd fix it?` |
| Founder, small team | `Worth 15 min next week?` |
| Engineering lead | `Want a quick async write-up instead of a call?` |
| Marketing lead | `Open to a brief Loom?` |
| Cold, generic | `Worth a quick chat?` ← weakest. Try to upgrade. |

**Never offer a calendar link in the first email.** Offer the option, then send the link only if they say yes. Conversion rate doubles.

## 8. Placeholder syntax in templates

Templates under `templates/` use `{{double-brace}}` placeholders. The `/write-email` command fills them from the lead row + active ICP **at draft time** — they're not a runtime template engine, just markers the agent substitutes.

| Placeholder | Source |
|---|---|
| `{{first_name}}` | First name from `decision_maker_name` (split on space) |
| `{{company}}` | `company` column |
| `{{hook}}` | One sentence derived from `fit_notes` per §2 |
| `{{value_prop}}` | One item from active ICP's `value_props` (pick the one most tied to the hook) |
| `{{ask}}` | From §7 decision tree |
| `{{cta}}` | A single closing question or line |
| `{{signature}}` | Active ICP's `signature_block` (omit for `casual` variant) |

If a placeholder can't be filled (e.g. `decision_maker_name` is empty), do not save the draft. Tell the user which field is missing and which command will fill it.

## 9. Final pre-save checklist

Before `Write`ing the `.eml` file:

1. Run the deliverability checklist (§5) — every box checked.
2. Run the hook quality tests (§2) — specificity, citation, no flattery.
3. Strip AI tells (§6).
4. Word-count the body — must be ≤ 120.
5. Subject character-count — must be ≤ 60.

If anything fails, fix and re-check. Don't ship a draft that fails any test.
