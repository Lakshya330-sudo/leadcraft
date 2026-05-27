import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

// dist/data/paths.js → plugin root is two levels up from dist/
const defaultPluginDir = path.resolve(here, "../..");
const defaultDataDir = path.join(defaultPluginDir, "data");

export const PLUGIN_DIR = process.env.LEADS_PLUGIN_DIR
  ? path.resolve(process.env.LEADS_PLUGIN_DIR)
  : defaultPluginDir;

export const DATA_DIR = process.env.LEADS_DATA_DIR
  ? path.resolve(process.env.LEADS_DATA_DIR)
  : defaultDataDir;

export const LEADS_CSV = path.join(DATA_DIR, "leads.csv");
export const LEADS_XLSX = path.join(DATA_DIR, "leads.xlsx");
export const OUTREACH_JSON = path.join(DATA_DIR, "outreach.json");
export const CONFIG_JSON = path.join(DATA_DIR, "config.json");
export const ICPS_DIR = path.join(DATA_DIR, "icps");
export const DRAFTS_DIR = path.join(DATA_DIR, "drafts");
export const EXPORTS_DIR = path.join(DATA_DIR, "exports");

export const COMMANDS_DIR = path.join(PLUGIN_DIR, "commands");
export const SKILLS_DIR = path.join(PLUGIN_DIR, "skills");
export const TEMPLATES_DIR = path.join(PLUGIN_DIR, "templates");
export const CLAUDE_MD = path.join(PLUGIN_DIR, "CLAUDE.md");
