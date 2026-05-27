# Leads Plugin — MCP Server

Optional Node-based wrapper that exposes the leads plugin's primitives over **Model Context Protocol** (MCP), so harnesses like **OpenCode**, **Hermes**, and any other MCP-compatible agent can drive the same lead-gen workflow without Claude Code.

> ⚠️ **This subfolder explicitly breaks the plugin's "pure markdown, no runtime" rule** — see [`../CLAUDE.md`](../CLAUDE.md) §1. It's the Phase 7 stretch goal documented in the roadmap, kept entirely isolated under `mcp-server/`. The Claude Code plugin itself still runs without any Node dependency.

## What this server exposes

| Surface | What's exposed | Why |
|---|---|---|
| **Tools** | CRUD on `leads.csv`, `outreach.json`, ICPs, drafts; xlsx regeneration | Any LLM-driven agent can read/write the plugin's canonical state |
| **Prompts** | The 17 slash commands, with their markdown bodies | The agent's LLM reads the operating manual and executes the workflow itself |
| **Resources** | Every file under `commands/`, `skills/`, `templates/` | Detail-on-demand for the agent — load `lead-discovery` skill when needed, not always |

**What this server does NOT expose:** the workflow logic itself. The agent's LLM (driven by the prompts + skills) does the reasoning, just like Claude Code does with the markdown plugin. The server is the substrate.

## Tools

| Tool | Description |
|---|---|
| `leads_list` | Query rows from `leads.csv`. Optional filters: `status`, `icp_slug`, `min_fit_score`. |
| `leads_get` | Get one row by `id`. |
| `leads_upsert` | Insert a new row or update fields on an existing one. Auto-assigns `id` on insert. |
| `leads_delete` | Remove a row by `id` (rarely needed — `/track-outreach <id> lost` is usually correct). |
| `outreach_log` | Append an event to `outreach.json[id]` and update the row's `status` per the state machine. |
| `outreach_history` | Read the full event array for a lead. |
| `icp_list` | List all ICP slugs + names + which is active. |
| `icp_get` | Read one ICP's JSON. |
| `icp_create` | Write a new ICP file. |
| `icp_set_active` | Update `data/icps/_active.txt`. |
| `drafts_write` | Write a draft `.eml` or `.md` to `data/drafts/`. |
| `drafts_list` | List drafts for a lead. |
| `xlsx_regenerate` | Rebuild `data/leads.xlsx` from `data/leads.csv`. |

## Prompts

All 17 slash commands are exposed as MCP prompts using their slash-name (with `/` stripped):

- `find-clients`, `write-email`, `icp`, `enrich-lead`, `qualify-leads`, `find-decision-maker`, `research-company`, `follow-up`, `track-outreach`, `reply-suggest`, `draft-linkedin`, `verify-emails`, `import-leads`, `export-crm`, `dedupe-leads`, `lead-stats`, `lead-config`

Each returns the matching markdown file's content as a user-role message. The agent's LLM reads it like a Claude Code slash command and executes the workflow via this server's tools.

## Resources

URI scheme: `leads://` followed by a path under the plugin root.

| URI | Returns |
|---|---|
| `leads://CLAUDE.md` | Full agent guide |
| `leads://commands/find-clients.md` | One command's markdown |
| `leads://skills/lead-discovery/SKILL.md` | One skill's markdown |
| `leads://templates/email-cold-intro.md` | One template |
| `leads://data/leads.csv` | Current state as CSV |
| `leads://data/icps/<slug>.json` | One ICP profile |
| `leads://data/outreach.json` | Full event log |

The server enumerates the available resources at startup so MCP clients can list them.

## Install & build

```bash
cd "d:/Leads plugin/mcp-server"
npm install
npm run build
```

The server entry point is compiled to `dist/index.js`.

## Configure your MCP client

### OpenCode

In your OpenCode config:

```json
{
  "mcpServers": {
    "leads": {
      "command": "node",
      "args": ["d:/Leads plugin/mcp-server/dist/index.js"],
      "env": {
        "LEADS_DATA_DIR": "d:/Leads plugin/data",
        "LEADS_PLUGIN_DIR": "d:/Leads plugin"
      }
    }
  }
}
```

### Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (mac) or `%APPDATA%/Claude/claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "leads": {
      "command": "node",
      "args": ["d:/Leads plugin/mcp-server/dist/index.js"],
      "env": {
        "LEADS_DATA_DIR": "d:/Leads plugin/data",
        "LEADS_PLUGIN_DIR": "d:/Leads plugin"
      }
    }
  }
}
```

### Generic stdio MCP client

Launch with stdio transport. The server reads JSON-RPC on stdin and writes on stdout.

```bash
LEADS_DATA_DIR="/path/to/data" LEADS_PLUGIN_DIR="/path/to/plugin" node dist/index.js
```

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `LEADS_DATA_DIR` | `<plugin>/data` | Where `leads.csv`, `outreach.json`, `icps/`, `drafts/` live |
| `LEADS_PLUGIN_DIR` | `..` from the compiled `dist/` | Root of the plugin (for resources / prompts) |

Both fall back to sensible defaults so `node dist/index.js` works from the plugin root without any env setup.

## Coexistence with Claude Code

The MCP server and the Claude Code plugin read and write the **same data directory**. You can use them in parallel:

- Run `/find-clients` in Claude Code → rows land in `data/leads.csv`.
- Have an OpenCode agent (via this MCP server) call `leads_list` → it sees those rows.
- The OpenCode agent calls `outreach_log` → events appear in `outreach.json` that Claude Code's `/lead-stats` reads.

State is shared via the filesystem. Both sides honor atomic writes (temp + rename) so there's no corruption.

## What this server still won't do

- ❌ Send emails — same rule as the markdown plugin. Drafts only.
- ❌ Scrape LinkedIn or other ToS-protected sites.
- ❌ Call paid lead APIs (Apollo/Clearbit/Hunter).
- ❌ Make Web searches itself — searching is a *client* responsibility. The harness drives `WebSearch`/`WebFetch` (or equivalent) and feeds results into `leads_upsert`. The server just persists.

## License

Same as the plugin (MIT).
