import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { COMMANDS_DIR } from "../data/paths.js";

/**
 * Expose every commands/*.md file as an MCP prompt. The prompt name is the slash command minus
 * the leading slash (e.g. "find-clients", "write-email"). The prompt content is the markdown body
 * verbatim — agents read it the same way Claude Code does when the user types /find-clients.
 *
 * All prompts accept a single optional `arguments` string that is appended to $ARGUMENTS in the body.
 */
export async function registerCommandPrompts(server: McpServer): Promise<void> {
  let files: string[];
  try {
    files = (await fs.readdir(COMMANDS_DIR)).filter((f) => f.endsWith(".md"));
  } catch (err: any) {
    if (err?.code === "ENOENT") {
      // Plugin not co-located — skip prompts; resources may still work if PLUGIN_DIR is set.
      return;
    }
    throw err;
  }

  for (const file of files) {
    const name = file.replace(/\.md$/, "");
    const fullPath = path.join(COMMANDS_DIR, file);

    server.registerPrompt(
      name,
      {
        title: `/${name}`,
        description: `Leads plugin slash command: /${name}. The body is loaded from commands/${file}.`,
        argsSchema: {
          arguments: z.string().optional().describe("Arguments passed to the command (substituted into $ARGUMENTS in the body)"),
        },
      },
      async ({ arguments: args }) => {
        let body: string;
        try {
          body = await fs.readFile(fullPath, "utf8");
        } catch (err: any) {
          body = `# /${name}\n\nError loading command body from ${fullPath}: ${err?.message ?? String(err)}`;
        }
        const finalText = args ? body.replace(/\$ARGUMENTS/g, args) : body;
        return {
          messages: [
            {
              role: "user",
              content: { type: "text", text: finalText },
            },
          ],
        };
      }
    );
  }
}
