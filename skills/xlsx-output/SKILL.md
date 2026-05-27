---
name: xlsx-output
description: How to (re)generate data/leads.xlsx from the canonical data/leads.csv. Best-effort across Python, PowerShell, and CSV-only fallback. Load whenever a command writes to leads.csv.
---

# XLSX Output

`data/leads.csv` is the source of truth. `data/leads.xlsx` is a derived view, regenerated after every write. **Never block on xlsx** — if no runtime is available, the user still has a fully-usable CSV.

## Generation policy

Try in this order and stop at the first success. Use the `Bash` tool on POSIX and `PowerShell` on Windows.

### Tier 1 — Python + pandas + openpyxl

Most user machines have Python. Single one-liner:

```bash
python -c "import pandas as pd; df=pd.read_csv('data/leads.csv'); df.to_excel('data/leads.xlsx', index=False, freeze_panes=(1,0), engine='openpyxl')"
```

If that fails with `ModuleNotFoundError: openpyxl`, fall through to Tier 2 — **do not** prompt the user to install it inline. Mention it in the final summary instead.

### Tier 2 — PowerShell `ImportExcel` module (Windows)

```powershell
Import-Csv 'data/leads.csv' | Export-Excel 'data/leads.xlsx' -FreezeTopRow -AutoSize -BoldTopRow
```

If `Export-Excel` isn't recognized (module not installed), fall through to Tier 3.

### Tier 3 — CSV-only fallback

Don't write a fake xlsx. Just:

1. Ensure `data/leads.csv` is well-formed (correct header, no stray rows).
2. In the user-facing summary, say:
   > `leads.xlsx` could not be regenerated (no Python+openpyxl or PowerShell ImportExcel found). Open `data/leads.csv` directly in Excel — it works identically. To get xlsx output, run `pip install pandas openpyxl` once.

## Detection helpers

Before trying Tier 1, check:

```bash
python -c "import pandas, openpyxl" 2>&1
```

Exit 0 → Tier 1 will work. Non-zero → skip to Tier 2.

Before trying Tier 2 on Windows:

```powershell
Get-Module -ListAvailable ImportExcel
```

Any output → Tier 2 will work.

## CSV writing rules (must hold before xlsx step)

When any command writes to `data/leads.csv`:

1. **Always include the header row.** If the file doesn't exist or is empty, write the header from CLAUDE.md §2 first.
2. **Quote fields containing `,` or `"` or `\n`** per RFC 4180. Escape inner `"` as `""`.
3. **Newline policy:** LF on POSIX, CRLF on Windows is also fine — Excel accepts both.
4. **Encoding:** UTF-8 without BOM. (PowerShell's default `Set-Content -Encoding UTF8` adds a BOM; use `-Encoding utf8NoBOM` on PS7+ or `[System.IO.File]::WriteAllText` on PS5.1.)
5. **Atomic writes:** Write to `data/leads.csv.tmp`, then rename to `data/leads.csv` to avoid corrupting on Ctrl-C.

## Reverse direction (xlsx → CSV, for `/import-leads`)

Same tier ladder, mirrored:

```bash
python -c "import pandas as pd; pd.read_excel('input.xlsx').to_csv('input.csv', index=False)"
```

```powershell
Import-Excel 'input.xlsx' | Export-Csv 'input.csv' -NoTypeInformation -Encoding utf8NoBOM
```

Tier 3 fallback for reverse: ask the user to save-as CSV in Excel and re-run the command pointing at the CSV.

## What this skill never does

- ❌ Hand-roll an XLSX (zip of XML) — too brittle, no benefit over CSV.
- ❌ Install dependencies automatically.
- ❌ Block the workflow if xlsx generation fails.
- ❌ Overwrite an open file silently — if the rename fails because Excel has `leads.xlsx` open, surface "close the file in Excel and run `/find-clients` again — your CSV is already updated."
