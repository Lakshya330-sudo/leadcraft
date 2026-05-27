---
variant: value
description: Value-first variant — leads with the outcome instead of the hook. Use when fit_notes is thin but the pain is industry-broad.
---

# Cold intro — value variant

Use when `fit_notes` is generic (e.g. "B2B SaaS, 15 people, no recent fundraising signal") but the ICP's value prop maps to a pain most companies in that segment share.

## Subject (pick ONE)

```
how {{peer_company}} cut {{metric}} {{by_x}}
```

Or:

```
{{specific_outcome}} for {{industry}} teams
```

Examples:
- `how a 12-person SaaS cut TTFB by 60%`
- `shipping App Router migrations in 3 weeks`

## Body skeleton

```
Hi {{first_name}},

{{value_prop_outcome_sentence}}

{{bridge_to_industry_pain}}

{{hook_specific_to_them}}

{{ask}} {{cta}}

{{signature}}
```

## Worked example

```
Subject: shipping App Router migrations in 3 weeks

Hi Sarah,

I migrate Next.js codebases off Pages Router in ~3 weeks — typical result is 40-60% better TTFB and your frontend team stops apologizing for the loader spinners.

Most B2B SaaS teams I work with were on Pages because it was the default in 2022; now App Router unlocks streaming and partial prerendering that actually moves the needle on Core Web Vitals.

Saw Acme is hiring two frontend engineers right now — feels like the right moment to give them a modernized codebase to land in.

Worth a 2-min Loom walking through what an Acme-specific migration would look like?

— Lakshya
Freelance React/Next.js — calendly.com/lakshya
```

Word count: 102. Subject: 36 chars. ✅

## Hard rules

- The first sentence is the value prop translated into a concrete outcome with a number if possible. Vague outcomes ("better performance") fail.
- `{{hook_specific_to_them}}` is still required — value-first ≠ generic. Even one sentence anchored to *this* company.
- If neither a concrete outcome nor a specific hook exists, switch to `--variant=intro` and run `/enrich-lead` first.
