---
description: Validate lead emails — regex syntax + DNS MX record check. No SMTP probe.
argument-hint: "[--ids=1,2,3 | --all | --status=drafted,sent]"
---

# /verify-emails

Sanity-checks `decision_maker_email` values across the spreadsheet. Two cheap, free, non-invasive checks:

1. **Syntax** — RFC-5322 permissive regex.
2. **MX records** — DNS lookup. A domain with no MX can't receive mail, so the address is undeliverable.

**No SMTP probe.** SMTP-pinging recipient servers (`RCPT TO:` without `DATA`) is noisy, often blocked, and damages your sender IP reputation. We don't do it.

**Read `CLAUDE.md` first.** Load `xlsx-output` for the post-write regen.

## Arguments

Pick one (mutually exclusive):

- `--ids=1,2,3` — comma-separated row ids
- `--all` — verify every row with a non-empty `decision_maker_email`
- `--status=<comma,list>` — verify rows whose `status` ∈ the given list (e.g. `--status=drafted,sent`)

Default if no flag: `--status=drafted,sent` (the rows where deliverability matters most).

## Run sequence

### Step 1 — Resolve target rows

Filter `data/leads.csv` by the chosen selector. Skip rows where `decision_maker_email` is empty. Echo the count of rows to check.

### Step 2 — Syntax check (per row)

For each target row's email:

1. **Strip leading `~`** (Tier 2/3 guess marker — see `lead-enrichment` §4). Remember it was a guess.
2. **Regex** (permissive RFC-5322 subset):

   ```
   ^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$
   ```

3. If the regex fails → mark `email-syntax-bad` in `notes`. Skip MX check for this row.

### Step 3 — DNS MX check (per row)

Extract the domain (everything after `@`). Look up MX records via the shell:

- **POSIX (`Bash`):** `nslookup -type=mx <domain>` or `dig +short MX <domain>`
- **Windows (`PowerShell`):** `Resolve-DnsName -Type MX -Name <domain> -ErrorAction SilentlyContinue`

Cache results by domain within the run — multiple rows from the same company only resolve once.

**Interpret the result:**

| Outcome | Marker |
|---|---|
| ≥1 MX record returned | `email-ok` |
| No MX records, but A record exists (some misconfigured domains accept mail via A fallback) | `email-mx-missing-fallback-a` |
| No MX, no A (or NXDOMAIN) | `email-mx-missing` |
| DNS timeout / network error | `email-dns-error` — retry once; if still fails, skip and don't mark the row |

### Step 4 — Write back

For each row checked, append the marker to `notes` with `; ` separator (don't overwrite). Examples:

```
notes: stack: Next.js; email-ok
notes: stack: Postgres; email-mx-missing  ⚠
```

Atomic CSV write + xlsx regen.

**Do not** change `decision_maker_email` itself — the field still holds whatever was there. The notes column carries the verification verdict.

### Step 5 — Report

```
Verified: 18 emails (12 from drafted, 6 from sent)

Results:
  email-ok:                14  ✅
  email-mx-missing:         2  ⚠ undeliverable
  email-syntax-bad:         1  ✅ now flagged
  email-mx-missing-fallback-a: 1  (possibly OK, but flaky)
  email-dns-error:          0

Guessed emails (~ prefix) checked: 11 / 18.
  → Even if MX passes, these still need verbal confirmation before sending.

⚠ Undeliverable rows: 12 (beta.co), 23 (gamma.xyz)
  Suggested action: /enrich-lead --refetch <id> to find an alternate, or /find-decision-maker <id>.
```

## Hard rules

- **No SMTP probe.** Ever. Only regex + DNS MX.
- **Cache MX results by domain** within a run — don't hammer DNS for 25 rows from 25 domains 4× each.
- **Strip `~` for the check, keep it in the cell.** A guessed email can still pass MX (the domain is real), but the verdict doesn't make the guess any less guess-y.
- **DNS errors retry once.** If still failing, skip silently — network blips shouldn't mark a row as bad.
- **Atomic write.**
