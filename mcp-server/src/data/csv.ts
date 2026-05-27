import { promises as fs } from "node:fs";
import path from "node:path";
import { LEAD_COLUMNS, Lead, LeadSchema, LeadColumn } from "./schema.js";
import { LEADS_CSV, DATA_DIR } from "./paths.js";

const HEADER = LEAD_COLUMNS.join(",");

/**
 * Atomic CSV write per xlsx-output SKILL.md §"CSV writing rules": write to .tmp, rename.
 * UTF-8 no BOM. LF line endings. RFC-4180 quoting.
 */
export async function writeLeadsCsv(rows: Lead[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const body = rows.map(rowToCsvLine).join("\n");
  const content = body ? `${HEADER}\n${body}\n` : `${HEADER}\n`;
  const tmp = `${LEADS_CSV}.tmp`;
  await fs.writeFile(tmp, content, "utf8");
  await fs.rename(tmp, LEADS_CSV);
}

export async function readLeadsCsv(): Promise<Lead[]> {
  let raw: string;
  try {
    raw = await fs.readFile(LEADS_CSV, "utf8");
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
  const lines = splitCsvLines(raw);
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]!);
  // Validate header matches canonical order (loose: allow any subset/superset, but map by name).
  const colIndex = new Map<string, number>();
  header.forEach((h, i) => colIndex.set(h, i));

  const rows: Lead[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim() === "") continue;
    const cells = parseCsvLine(line);
    const obj: Record<string, unknown> = {};
    for (const col of LEAD_COLUMNS) {
      const idx = colIndex.get(col);
      const raw = idx === undefined ? "" : cells[idx] ?? "";
      obj[col] = coerceCell(col, raw);
    }
    const parsed = LeadSchema.safeParse(obj);
    if (parsed.success) rows.push(parsed.data);
    // Silently skip malformed rows — they shouldn't exist if the plugin wrote them, but be forgiving.
  }
  return rows;
}

function coerceCell(col: LeadColumn, raw: string): unknown {
  if (col === "id") {
    if (raw === "") return 0; // will fail validation; caller should never have id="" on a real row
    const n = Number(raw);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }
  if (col === "fit_score") {
    if (raw === "") return "";
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.trunc(n))) : "";
  }
  return raw;
}

function rowToCsvLine(row: Lead): string {
  return LEAD_COLUMNS.map((col) => quoteCell(String(row[col] ?? ""))).join(",");
}

function quoteCell(s: string): string {
  if (s === "") return "";
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Split a CSV file into rows, handling quoted cells with embedded newlines. */
function splitCsvLines(content: string): string[] {
  const lines: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;
    if (ch === '"') {
      // toggle if not a doubled quote
      if (inQuotes && content[i + 1] === '"') {
        cur += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        cur += '"';
      }
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && content[i + 1] === "\n") i++;
      lines.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

/** Bootstrap an empty leads.csv with just the header if it doesn't exist. */
export async function ensureLeadsCsv(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(LEADS_CSV);
  } catch {
    await fs.writeFile(LEADS_CSV, `${HEADER}\n`, "utf8");
  }
}

export async function nextLeadId(rows: Lead[]): Promise<number> {
  if (rows.length === 0) return 1;
  return Math.max(...rows.map((r) => r.id)) + 1;
}
