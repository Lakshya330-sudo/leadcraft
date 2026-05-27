---
variant: intro
description: Default cold-intro template — four-part structure (hook → relevance → ask → CTA).
---

# Cold intro — default variant

Use when the lead has a strong, specific `fit_notes` you can cite directly. This is the default for `/write-email <id>`.

## Subject (pick ONE pattern — see email-personalization §3)

```
{{company}} — {{specific_question}}?
```

Examples generated from the pattern:
- `Acme — still on Pages Router?`
- `Beta Co — frontend after the seed round?`

## Body skeleton

```
Hi {{first_name}},

{{hook}}

{{value_prop_tied_to_hook}} — usually means {{specific_outcome}} in {{rough_timeframe}}.

{{ask}}

{{cta}}

{{signature}}
```

## Worked example (do NOT ship verbatim — illustration only)

```
Subject: Acme — still on Pages Router?

Hi Sarah,

Noticed you're hiring two frontend engineers on Greenhouse — and the careers page is still on Pages Router.

I migrate Next.js apps from Pages → App Router as a fractional engagement — usually a 2-3 week project and the new hires onboard onto a modernized codebase instead of fighting legacy patterns.

Want me to send a 2-min Loom showing how I'd approach Acme specifically?

— Lakshya
Freelance React/Next.js — calendly.com/lakshya
```

Word count: 67. Subject: 32 chars. ✅ both within caps.

## Hard rules for this template

- `{{hook}}` MUST be derived from `fit_notes`. If `fit_notes` is empty, abort and run `/enrich-lead` first.
- `{{value_prop_tied_to_hook}}` MUST pick the ICP value-prop most relevant to the hook, not the first one.
- `{{cta}}` MUST be a question, not a statement. Conversion drops on statements.
- No links except in `{{signature}}`.
