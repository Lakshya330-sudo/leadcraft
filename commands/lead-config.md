---
description: View or change plugin defaults — N, output format, source allow/deny, signature block
argument-hint: "[show | set <key> <value>]"
---

# /lead-config

> **Phase 0 stub — read/write supported; advanced keys land in Phase 6.**

**Read `CLAUDE.md` first.**

Config lives at `data/config.json`:

```json
{
  "default_n":           25,
  "output_format":       "both",
  "source_allowlist":    [],
  "source_denylist":     ["upwork.com", "fiverr.com", "linkedin.com"],
  "default_signature":   "",
  "max_leads_per_run":   100
}
```

## Subcommands

- `show` (or empty) → pretty-print current config (create file with defaults if missing)
- `set default_n 50` → update one key
- `set source_denylist add upwork.com` → array push
- `set source_denylist remove upwork.com` → array pull

Validate types. `output_format` ∈ {`csv`, `xlsx`, `both`}. `default_n` ∈ [1, `max_leads_per_run`].
