import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { readOutreach, writeOutreach } from "../data/json.js";
import { readLeadsCsv, writeLeadsCsv } from "../data/csv.js";
import {
  OutreachEvent,
  OutreachEventSchema,
  STATUSES,
  isValidTransition,
} from "../data/schema.js";
import { todayISO } from "../util/domain.js";
import { regenerateXlsxBestEffort } from "./xlsx.js";

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerOutreachTools(server: McpServer): void {
  server.registerTool(
    "outreach_log",
    {
      description:
        "Append an event to outreach.json[<id>] and update the row's status per the state machine (outreach-tracking SKILL.md §1). Validates state transitions and refuses invalid ones (e.g. drafted→replied without an intervening sent).",
      inputSchema: {
        id: z.number().int().positive(),
        kind: z.enum([
          "draft",
          "sent",
          "opened",
          "follow-up",
          "replied",
          "booked",
          "lost",
          "nurture",
          "linkedin-dm",
          "reply-draft",
          "auto-reply",
        ]),
        channel: z.enum(["email", "linkedin", "twitter", "phone", "other"]).default("email"),
        at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date in YYYY-MM-DD (default: today)"),
        notes: z.string().max(200).default(""),
        variant: z.string().optional(),
        day: z.number().int().optional(),
        file: z.string().optional(),
      },
    },
    async ({ id, kind, channel, at, notes, variant, day, file }) => {
      const rows = await readLeadsCsv();
      const rowIdx = rows.findIndex((r) => r.id === id);
      if (rowIdx === -1) return textResult(`No row with id=${id}`);
      const row = rows[rowIdx]!;

      const date = at ?? todayISO();

      // Determine new status based on event kind (kinds that don't change status: draft, follow-up, linkedin-dm, reply-draft, auto-reply).
      const statusChangingKinds: Record<string, string> = {
        sent: "sent",
        opened: "opened",
        replied: "replied",
        booked: "booked",
        lost: "lost",
        nurture: "nurture",
      };
      const targetStatus = statusChangingKinds[kind];

      if (targetStatus && row.status !== targetStatus) {
        if (!isValidTransition(row.status, targetStatus)) {
          return textResult(
            `Invalid transition ${row.status} → ${targetStatus} for row ${id}. See outreach-tracking SKILL.md §1 for the state machine.`
          );
        }
      }

      const eventInput: any = { kind, channel, at: date, notes };
      if (variant !== undefined) eventInput.variant = variant;
      if (day !== undefined) eventInput.day = day;
      if (file !== undefined) eventInput.file = file;
      const event = OutreachEventSchema.parse(eventInput);

      const outreach = await readOutreach();
      const key = String(id);
      const arr = outreach[key] ?? [];
      arr.push(event);
      outreach[key] = arr;
      await writeOutreach(outreach);

      // Update row.
      let rowChanged = false;
      if (targetStatus && row.status !== targetStatus) {
        row.status = targetStatus as any;
        rowChanged = true;
      }
      // last_contacted_at: only outbound touches.
      if (kind === "sent" || kind === "follow-up" || kind === "linkedin-dm" || kind === "reply-draft") {
        row.last_contacted_at = date;
        rowChanged = true;
      }
      if (rowChanged) {
        rows[rowIdx] = row;
        await writeLeadsCsv(rows);
        await regenerateXlsxBestEffort();
      }

      return jsonResult({ logged: event, row_status: row.status, last_contacted_at: row.last_contacted_at });
    }
  );

  server.registerTool(
    "outreach_history",
    {
      description: "Return the full event array for a lead, oldest-first.",
      inputSchema: { id: z.number().int().positive() },
    },
    async ({ id }) => {
      const outreach = await readOutreach();
      const events = outreach[String(id)] ?? [];
      return jsonResult({ id, count: events.length, events });
    }
  );

  server.registerTool(
    "outreach_all",
    {
      description: "Return the full outreach.json map. Use sparingly — can be large.",
      inputSchema: {},
    },
    async () => {
      const outreach = await readOutreach();
      return jsonResult(outreach);
    }
  );
}
