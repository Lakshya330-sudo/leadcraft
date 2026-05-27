import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  listIcpSlugs,
  readIcp,
  writeIcp,
  readActiveIcpSlug,
  writeActiveIcpSlug,
} from "../data/json.js";
import { IcpSchema } from "../data/schema.js";
import { todayISO } from "../util/domain.js";

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function registerIcpTools(server: McpServer): void {
  server.registerTool(
    "icp_list",
    {
      description: "List all ICP slugs + names, marking the active one.",
      inputSchema: {},
    },
    async () => {
      const slugs = await listIcpSlugs();
      const active = await readActiveIcpSlug();
      const items: Array<{ slug: string; name: string; active: boolean }> = [];
      for (const slug of slugs) {
        const icp = await readIcp(slug);
        items.push({ slug, name: icp?.name ?? "(parse error)", active: slug === active });
      }
      return jsonResult({ active, items });
    }
  );

  server.registerTool(
    "icp_get",
    {
      description: "Read one ICP profile by slug, or the active one if slug is omitted.",
      inputSchema: { slug: z.string().optional() },
    },
    async ({ slug }) => {
      const effective = slug ?? (await readActiveIcpSlug());
      if (!effective) return textResult("No active ICP. Pass `slug` or run icp_set_active first.");
      const icp = await readIcp(effective);
      if (!icp) return textResult(`ICP '${effective}' not found.`);
      return jsonResult(icp);
    }
  );

  server.registerTool(
    "icp_create",
    {
      description:
        "Create a new ICP. Validates against icp-management SKILL.md schema. Auto-sets created_at and updated_at to today. Does NOT set active — call icp_set_active for that.",
      inputSchema: {
        slug: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string().min(1),
        service_offered: z.string().min(1),
        target_industry: z.array(z.string()).min(1),
        target_size: z.array(z.string()).default([]),
        target_geography: z.array(z.string()).default([]),
        buying_signals: z.array(z.string()).default([]),
        exclusion_signals: z.array(z.string()).default([]),
        value_props: z.array(z.string()).min(1),
        signature_block: z.string().default(""),
        overwrite: z.boolean().default(false),
      },
    },
    async (input) => {
      const { overwrite, ...rest } = input;
      const existing = await readIcp(input.slug);
      if (existing && !overwrite) {
        return textResult(
          `ICP '${input.slug}' already exists. Pass overwrite=true to replace, or pick a different slug.`
        );
      }
      const today = todayISO();
      const icp = IcpSchema.parse({
        ...rest,
        created_at: existing?.created_at ?? today,
        updated_at: today,
      });
      await writeIcp(icp);
      return jsonResult({ action: existing ? "overwritten" : "created", icp });
    }
  );

  server.registerTool(
    "icp_set_active",
    {
      description: "Set the active ICP slug. Writes data/icps/_active.txt.",
      inputSchema: { slug: z.string() },
    },
    async ({ slug }) => {
      const icp = await readIcp(slug);
      if (!icp) return textResult(`ICP '${slug}' not found. Create it first via icp_create.`);
      await writeActiveIcpSlug(slug);
      return jsonResult({ active: slug });
    }
  );
}
