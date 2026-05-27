import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { promises as fs } from "node:fs";
import { LEADS_CSV, LEADS_XLSX } from "../data/paths.js";
import { readLeadsCsv } from "../data/csv.js";
import { LEAD_COLUMNS } from "../data/schema.js";

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

/**
 * Regenerate leads.xlsx from leads.csv using exceljs. Best-effort — if exceljs isn't installed
 * or the file is locked (e.g. Excel has it open on Windows), surface the error but don't throw.
 *
 * Honors the xlsx-output SKILL.md contract: CSV is canonical, xlsx is derived, never block on xlsx failure.
 */
export async function regenerateXlsxBestEffort(): Promise<{ ok: boolean; reason?: string }> {
  try {
    // Dynamic import so missing exceljs doesn't crash the server at startup.
    const exceljsMod = await import("exceljs").catch(() => null);
    if (!exceljsMod) {
      return { ok: false, reason: "exceljs not installed — leads.csv is up to date; run `npm install` in mcp-server/ to enable xlsx output" };
    }
    const ExcelJS = (exceljsMod.default ?? exceljsMod) as any;

    const rows = await readLeadsCsv();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Leads");
    sheet.columns = LEAD_COLUMNS.map((name) => ({ header: name, key: name, width: estimateWidth(name) }));
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    for (const r of rows) {
      sheet.addRow(r);
    }
    const tmp = `${LEADS_XLSX}.tmp`;
    await workbook.xlsx.writeFile(tmp);
    await fs.rename(tmp, LEADS_XLSX);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: err?.message ?? String(err) };
  }
}

function estimateWidth(col: string): number {
  if (col === "id") return 6;
  if (col === "fit_score") return 10;
  if (col === "status") return 10;
  if (col === "country" || col === "size_hint") return 12;
  if (col.includes("date") || col.endsWith("_at")) return 14;
  if (col.includes("notes") || col === "description") return 50;
  if (col.includes("url") || col.includes("email")) return 35;
  return 22;
}

export function registerXlsxTools(server: McpServer): void {
  server.registerTool(
    "xlsx_regenerate",
    {
      description:
        "Rebuild data/leads.xlsx from data/leads.csv. Best-effort — if exceljs isn't available, returns a soft failure but the CSV remains canonical.",
      inputSchema: {},
    },
    async () => {
      const result = await regenerateXlsxBestEffort();
      return jsonResult(result);
    }
  );
}
