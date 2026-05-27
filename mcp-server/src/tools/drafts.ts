import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DRAFTS_DIR } from "../data/paths.js";
import { todayISO } from "../util/domain.js";

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerDraftsTools(server: McpServer): void {
  server.registerTool(
    "drafts_write",
    {
      description:
        "Write a draft to data/drafts/<id>-<YYYYMMDD>[-suffix].<ext>. Used by write-email, follow-up, draft-linkedin, reply-suggest. The agent is responsible for content; this tool just persists. Never sends.",
      inputSchema: {
        id: z.number().int().positive(),
        content: z.string().min(1),
        ext: z.enum(["eml", "md"]).default("eml"),
        suffix: z.string().regex(/^[a-z0-9-]*$/).optional().describe("e.g. 'followup', 'breakup', 'linkedin', 'reply'"),
      },
    },
    async ({ id, content, ext, suffix }) => {
      await fs.mkdir(DRAFTS_DIR, { recursive: true });
      const datePart = todayISO().replace(/-/g, "");
      const suffixPart = suffix ? `-${suffix}` : "";
      let filename = `${id}-${datePart}${suffixPart}.${ext}`;
      let fullPath = path.join(DRAFTS_DIR, filename);
      // If exists, append HHMM to disambiguate same-day re-runs.
      try {
        await fs.access(fullPath);
        const t = new Date();
        const hm = `${String(t.getHours()).padStart(2, "0")}${String(t.getMinutes()).padStart(2, "0")}`;
        filename = `${id}-${datePart}${suffixPart}-${hm}.${ext}`;
        fullPath = path.join(DRAFTS_DIR, filename);
      } catch {
        // doesn't exist, fine
      }
      const tmp = `${fullPath}.tmp`;
      await fs.writeFile(tmp, content, "utf8");
      await fs.rename(tmp, fullPath);
      return jsonResult({ path: fullPath, bytes: Buffer.byteLength(content, "utf8") });
    }
  );

  server.registerTool(
    "drafts_list",
    {
      description: "List drafts for one lead (or all if id omitted), newest first.",
      inputSchema: { id: z.number().int().positive().optional() },
    },
    async ({ id }) => {
      try {
        const entries = await fs.readdir(DRAFTS_DIR);
        const filtered = id
          ? entries.filter((e) => e.startsWith(`${id}-`))
          : entries;
        const items = await Promise.all(
          filtered.map(async (name) => {
            const full = path.join(DRAFTS_DIR, name);
            const stat = await fs.stat(full);
            return { name, path: full, size: stat.size, mtime: stat.mtime.toISOString() };
          })
        );
        items.sort((a, b) => b.mtime.localeCompare(a.mtime));
        return jsonResult({ count: items.length, items });
      } catch (err: any) {
        if (err?.code === "ENOENT") return jsonResult({ count: 0, items: [] });
        throw err;
      }
    }
  );

  server.registerTool(
    "drafts_read",
    {
      description: "Read a draft file by its filename (within data/drafts/). Path traversal is blocked.",
      inputSchema: { filename: z.string() },
    },
    async ({ filename }) => {
      if (filename.includes("/") || filename.includes("\\") || filename.includes("..")) {
        return textResult("Invalid filename — must be a basename within data/drafts/.");
      }
      const full = path.join(DRAFTS_DIR, filename);
      try {
        const content = await fs.readFile(full, "utf8");
        return textResult(content);
      } catch (err: any) {
        if (err?.code === "ENOENT") return textResult(`Draft not found: ${filename}`);
        throw err;
      }
    }
  );
}
