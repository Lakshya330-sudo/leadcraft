import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { readLeadsCsv, writeLeadsCsv, nextLeadId } from "../data/csv.js";
import { Lead, LeadSchema, STATUSES } from "../data/schema.js";
import { normalizeDomain, todayISO } from "../util/domain.js";
import { regenerateXlsxBestEffort } from "./xlsx.js";

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerLeadsTools(server: McpServer): void {
  server.registerTool(
    "leads_list",
    {
      description:
        "List leads from data/leads.csv with optional filters. Returns JSON array. Use min_fit_score for warm-prospect shortlists.",
      inputSchema: {
        status: z.enum(STATUSES).optional().describe("Filter by status"),
        icp_slug: z.string().optional().describe("Filter by ICP slug"),
        min_fit_score: z.number().int().min(0).max(100).optional().describe("Minimum fit_score (inclusive)"),
        limit: z.number().int().positive().max(500).optional().describe("Max rows to return"),
      },
    },
    async ({ status, icp_slug, min_fit_score, limit }) => {
      let rows = await readLeadsCsv();
      if (status) rows = rows.filter((r) => r.status === status);
      if (icp_slug) rows = rows.filter((r) => r.icp_slug === icp_slug);
      if (typeof min_fit_score === "number") {
        rows = rows.filter((r) => typeof r.fit_score === "number" && r.fit_score >= min_fit_score);
      }
      if (typeof limit === "number") rows = rows.slice(0, limit);
      return jsonResult({ count: rows.length, rows });
    }
  );

  server.registerTool(
    "leads_get",
    {
      description: "Get a single lead row by id.",
      inputSchema: { id: z.number().int().positive() },
    },
    async ({ id }) => {
      const rows = await readLeadsCsv();
      const row = rows.find((r) => r.id === id);
      if (!row) return textResult(`No row with id=${id}. Nearest ids: ${nearestIds(rows, id).join(", ")}`);
      return jsonResult(row);
    }
  );

  server.registerTool(
    "leads_upsert",
    {
      description:
        "Insert a new lead or update fields on an existing one. If id is provided and matches, update; if id is omitted, insert with a fresh id. Normalizes domain. Refuses to overwrite a non-empty cell unless the new value is non-empty.",
      inputSchema: {
        id: z.number().int().positive().optional(),
        company: z.string().optional(),
        domain: z.string().optional(),
        country: z.string().optional(),
        size_hint: z.string().optional(),
        contact_page_url: z.string().optional(),
        description: z.string().optional(),
        fit_score: z.number().int().min(0).max(100).optional(),
        fit_notes: z.string().optional(),
        decision_maker_name: z.string().optional(),
        decision_maker_title: z.string().optional(),
        decision_maker_email: z.string().optional(),
        decision_maker_source: z.string().optional(),
        source_url: z.string().optional(),
        status: z.enum(STATUSES).optional(),
        last_contacted_at: z.string().optional(),
        last_enriched_at: z.string().optional(),
        icp_slug: z.string().optional(),
        notes: z.string().optional(),
        append_fit_notes: z
          .string()
          .optional()
          .describe("Append to fit_notes with '; ' separator instead of overwriting"),
        append_notes: z.string().optional().describe("Append to notes with '; ' separator"),
      },
    },
    async (input) => {
      const rows = await readLeadsCsv();
      const incomingDomain = input.domain ? normalizeDomain(input.domain) : undefined;

      if (input.id) {
        const idx = rows.findIndex((r) => r.id === input.id);
        if (idx === -1) return textResult(`No row with id=${input.id}; refusing to insert with a caller-supplied id.`);
        const existing = rows[idx]!;
        const updated = applyUpdate(existing, input, incomingDomain);
        rows[idx] = updated;
        await writeLeadsCsv(rows);
        await regenerateXlsxBestEffort();
        return jsonResult({ action: "updated", row: updated });
      }

      // Insert path.
      if (!input.company || !incomingDomain) {
        return textResult("Insert requires at least 'company' and 'domain'.");
      }
      // Dedup on domain.
      const existing = rows.find((r) => normalizeDomain(r.domain) === incomingDomain);
      if (existing) {
        return jsonResult({
          action: "duplicate",
          existing_id: existing.id,
          message: `Domain ${incomingDomain} already exists as id=${existing.id}. Pass id=${existing.id} to update.`,
        });
      }
      const newId = await nextLeadId(rows);
      const newRow = LeadSchema.parse({
        id: newId,
        company: input.company,
        domain: incomingDomain,
        country: input.country ?? "",
        size_hint: input.size_hint ?? "",
        contact_page_url: input.contact_page_url ?? "",
        description: input.description ?? "",
        fit_score: input.fit_score ?? "",
        fit_notes: input.fit_notes ?? (input.append_fit_notes ?? ""),
        decision_maker_name: input.decision_maker_name ?? "",
        decision_maker_title: input.decision_maker_title ?? "",
        decision_maker_email: input.decision_maker_email ?? "",
        decision_maker_source: input.decision_maker_source ?? "",
        source_url: input.source_url ?? "",
        status: input.status ?? "new",
        last_contacted_at: input.last_contacted_at ?? "",
        last_enriched_at: input.last_enriched_at ?? "",
        icp_slug: input.icp_slug ?? "",
        notes: input.notes ?? (input.append_notes ?? ""),
      });
      rows.push(newRow);
      await writeLeadsCsv(rows);
      await regenerateXlsxBestEffort();
      return jsonResult({ action: "inserted", row: newRow });
    }
  );

  server.registerTool(
    "leads_delete",
    {
      description:
        "Remove a row by id. Rarely the right call — prefer outreach_log with status='lost' which preserves history. Use this only when correcting bad imports.",
      inputSchema: { id: z.number().int().positive() },
    },
    async ({ id }) => {
      const rows = await readLeadsCsv();
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return textResult(`No row with id=${id}`);
      const [removed] = rows.splice(idx, 1);
      await writeLeadsCsv(rows);
      await regenerateXlsxBestEffort();
      return jsonResult({ action: "deleted", row: removed });
    }
  );

  server.registerTool(
    "leads_today",
    {
      description: "Return today's date in YYYY-MM-DD (local time). Convenience for setting last_contacted_at etc.",
      inputSchema: {},
    },
    async () => textResult(todayISO())
  );
}

function applyUpdate(existing: Lead, patch: any, normalizedDomain?: string): Lead {
  const next: any = { ...existing };
  const directFields: (keyof Lead)[] = [
    "company",
    "country",
    "size_hint",
    "contact_page_url",
    "description",
    "fit_score",
    "decision_maker_name",
    "decision_maker_title",
    "decision_maker_email",
    "decision_maker_source",
    "source_url",
    "status",
    "last_contacted_at",
    "last_enriched_at",
    "icp_slug",
  ];
  for (const f of directFields) {
    if (patch[f] !== undefined && patch[f] !== "") next[f] = patch[f];
  }
  if (normalizedDomain) next.domain = normalizedDomain;

  // Overwrite-only-if-empty for fit_notes/notes unless explicit value passed.
  if (patch.fit_notes !== undefined && patch.fit_notes !== "") next.fit_notes = patch.fit_notes;
  if (patch.notes !== undefined && patch.notes !== "") next.notes = patch.notes;

  if (patch.append_fit_notes) {
    next.fit_notes = next.fit_notes ? `${next.fit_notes}; ${patch.append_fit_notes}` : patch.append_fit_notes;
  }
  if (patch.append_notes) {
    next.notes = next.notes ? `${next.notes}; ${patch.append_notes}` : patch.append_notes;
  }

  return LeadSchema.parse(next);
}

function nearestIds(rows: Lead[], target: number): number[] {
  return rows
    .map((r) => r.id)
    .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))
    .slice(0, 5)
    .sort((a, b) => a - b);
}
