import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  PLUGIN_DIR,
  COMMANDS_DIR,
  SKILLS_DIR,
  TEMPLATES_DIR,
  CLAUDE_MD,
  LEADS_CSV,
  OUTREACH_JSON,
  ICPS_DIR,
} from "../data/paths.js";

/**
 * Expose plugin markdown + data files as MCP resources under the `leads://` URI scheme.
 * URIs map to filesystem paths under PLUGIN_DIR.
 */
export function registerResources(server: McpServer): void {
  // 1. CLAUDE.md — the agent guide. Single resource.
  server.registerResource(
    "claude-md",
    "leads://CLAUDE.md",
    {
      title: "CLAUDE.md — Leads plugin agent guide",
      description:
        "The canonical operating manual: data contracts, source policy, status state machine, and roadmap. Read this before invoking any command.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: await safeRead(CLAUDE_MD) }],
    })
  );

  // 2. Commands — one resource per file under commands/.
  server.registerResource(
    "command",
    new ResourceTemplate("leads://commands/{file}", {
      list: async () => ({
        resources: (await safeListDir(COMMANDS_DIR, ".md")).map((file) => ({
          uri: `leads://commands/${file}`,
          name: file.replace(/\.md$/, ""),
          mimeType: "text/markdown",
          description: `Slash command: /${file.replace(/\.md$/, "")}`,
        })),
      }),
    }),
    {
      title: "Slash command prompt",
      description: "The markdown body that runs when a slash command is invoked.",
      mimeType: "text/markdown",
    },
    async (uri, { file }) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: await safeRead(path.join(COMMANDS_DIR, String(file))) }],
    })
  );

  // 3. Skills — one resource per SKILL.md under skills/<name>/.
  server.registerResource(
    "skill",
    new ResourceTemplate("leads://skills/{name}/SKILL.md", {
      list: async () => ({
        resources: (await safeListSubdirs(SKILLS_DIR)).map((name) => ({
          uri: `leads://skills/${name}/SKILL.md`,
          name: `skill-${name}`,
          mimeType: "text/markdown",
          description: `Reference skill: ${name}`,
        })),
      }),
    }),
    {
      title: "Skill",
      description: "Reference material for one skill (e.g. lead-discovery, email-personalization).",
      mimeType: "text/markdown",
    },
    async (uri, { name }) => ({
      contents: [{
        uri: uri.href,
        mimeType: "text/markdown",
        text: await safeRead(path.join(SKILLS_DIR, String(name), "SKILL.md")),
      }],
    })
  );

  // 4. Templates — one resource per file under templates/.
  server.registerResource(
    "template",
    new ResourceTemplate("leads://templates/{file}", {
      list: async () => ({
        resources: (await safeListDir(TEMPLATES_DIR, ".md")).map((file) => ({
          uri: `leads://templates/${file}`,
          name: `template-${file.replace(/\.md$/, "")}`,
          mimeType: "text/markdown",
          description: `Email/DM template: ${file.replace(/\.md$/, "")}`,
        })),
      }),
    }),
    {
      title: "Outreach template",
      description: "Cold email / follow-up / LinkedIn DM templates.",
      mimeType: "text/markdown",
    },
    async (uri, { file }) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: await safeRead(path.join(TEMPLATES_DIR, String(file))) }],
    })
  );

  // 5. Data — leads.csv, outreach.json, ICPs as read-only resources.
  server.registerResource(
    "leads-csv",
    "leads://data/leads.csv",
    {
      title: "Current leads CSV",
      description: "Live snapshot of data/leads.csv.",
      mimeType: "text/csv",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/csv", text: await safeRead(LEADS_CSV) }],
    })
  );

  server.registerResource(
    "outreach-json",
    "leads://data/outreach.json",
    {
      title: "Outreach event log",
      description: "Append-only event log for every lead.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "application/json", text: await safeRead(OUTREACH_JSON, "{}") }],
    })
  );

  server.registerResource(
    "icp",
    new ResourceTemplate("leads://data/icps/{slug}.json", {
      list: async () => {
        const files = await safeListDir(ICPS_DIR, ".json");
        return {
          resources: files
            .filter((f) => f !== "_active.txt")
            .map((file) => ({
              uri: `leads://data/icps/${file}`,
              name: `icp-${file.replace(/\.json$/, "")}`,
              mimeType: "application/json",
              description: `Ideal Customer Profile: ${file.replace(/\.json$/, "")}`,
            })),
        };
      },
    }),
    {
      title: "ICP profile",
      description: "One Ideal Customer Profile JSON.",
      mimeType: "application/json",
    },
    async (uri, { slug }) => ({
      contents: [{
        uri: uri.href,
        mimeType: "application/json",
        text: await safeRead(path.join(ICPS_DIR, `${String(slug)}.json`)),
      }],
    })
  );
}

async function safeRead(filePath: string, fallback = ""): Promise<string> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err: any) {
    if (err?.code === "ENOENT") return fallback;
    return `# Error reading ${filePath}\n\n${err?.message ?? String(err)}`;
  }
}

async function safeListDir(dir: string, ext: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir);
    return entries.filter((e) => e.endsWith(ext)).sort();
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}

async function safeListSubdirs(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}
