---
description: Define, list, or activate an Ideal Customer Profile (ICP) for the leads plugin
argument-hint: "[list | use <slug> | new]"
---

# /icp

You are running the **Ideal Customer Profile manager** for the leads plugin.

**Always read `CLAUDE.md` at the project root first** to load the data contracts. Then load the `icp-management` skill for the schema and scoring rubric.

## Subcommands

Parse `$ARGUMENTS`:

- empty or `new` → **create a new ICP** (interactive flow below)
- `list` → list all ICPs in `data/icps/` with their `name` and `slug`, marking the active one
- `use <slug>` → set `<slug>` as the active ICP by writing `data/icps/_active.txt`
- `show <slug>` → pretty-print one ICP JSON

## Create flow (when subcommand is `new` or empty)

Ask **one question at a time** using `AskUserQuestion` so the user can pick from suggestions or supply their own. Required fields, in order:

1. **What service or skill are you offering?** (free text, e.g. "React + Next.js development", "brand identity design", "B2B copywriting")
2. **What industries should I target?** (multi-select with suggested options inferred from the service)
3. **What company size?** (multi-select: `solo`, `2-10`, `11-50`, `51-200`, `201-1000`, `1000+`)
4. **What geography?** (multi-select: US, UK, EU, APAC, LATAM, Remote-friendly, Anywhere)
5. **Buying signals** — what tells you a company needs this *now*? (multi-select with suggested signals; allow "Other")
6. **Exclusion signals** — what makes a company a bad fit? (multi-select)
7. **Your top 2-3 value propositions** (free text, one per line)
8. **Signature block** for cold emails (free text — name, role, link)

After collecting, derive a kebab-case `slug` from the service (e.g. "react-saas"). If a file already exists at `data/icps/<slug>.json`, append a numeric suffix.

Write the JSON in the exact shape specified in `CLAUDE.md` §2 (data contract for `data/icps/<slug>.json`). Set `created_at` and `updated_at` to today's date. Then write `data/icps/_active.txt` containing just the new slug.

Confirm with a short summary: name, slug, "saved to `data/icps/<slug>.json` and set as active."

## Notes

- If `data/icps/` doesn't exist yet, create it.
- Validate non-empty service, industry, and at least one value prop before writing.
- Never overwrite an existing ICP file silently — append a suffix if needed.
