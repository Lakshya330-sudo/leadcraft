#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerLeadsTools } from "./tools/leads.js";
import { registerOutreachTools } from "./tools/outreach.js";
import { registerIcpTools } from "./tools/icp.js";
import { registerDraftsTools } from "./tools/drafts.js";
import { registerXlsxTools } from "./tools/xlsx.js";
import { registerResources } from "./resources/markdown.js";
import { registerCommandPrompts } from "./prompts/commands.js";
import { ensureLeadsCsv } from "./data/csv.js";
import { DATA_DIR, PLUGIN_DIR } from "./data/paths.js";

async function main() {
  // Bootstrap leads.csv with header if missing so leads_list / leads_upsert work on a fresh install.
  await ensureLeadsCsv();

  const server = new McpServer({
    name: "leads",
    version: "0.1.0",
  });

  registerLeadsTools(server);
  registerOutreachTools(server);
  registerIcpTools(server);
  registerDraftsTools(server);
  registerXlsxTools(server);
  registerResources(server);
  await registerCommandPrompts(server);

  // stderr is conventional for MCP startup diagnostics — stdout is reserved for the JSON-RPC stream.
  console.error(`[leads-mcp] PLUGIN_DIR=${PLUGIN_DIR}`);
  console.error(`[leads-mcp] DATA_DIR=${DATA_DIR}`);
  console.error(`[leads-mcp] ready (stdio transport)`);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[leads-mcp] fatal:", err);
  process.exit(1);
});
