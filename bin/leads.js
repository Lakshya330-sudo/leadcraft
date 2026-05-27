#!/usr/bin/env node
/* eslint-disable no-console */
"use strict";

const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { spawn } = require("node:child_process");

const PKG_ROOT = path.resolve(__dirname, "..");
const ARGS = process.argv.slice(2);

const COMMANDS = [
  ["install",   "Copy the plugin into ~/.claude/plugins/leads/ (or --target=<path>)"],
  ["uninstall", "Remove the installed plugin"],
  ["mcp",       "Run the MCP server (stdio transport, for OpenCode / Hermes / etc.)"],
  ["where",     "Print the resolved install path"],
  ["doctor",    "Diagnose install state — what's where, what's missing"],
  ["version",   "Print plugin version"],
  ["help",      "Show this help"],
];

function getFlag(name, fallback) {
  const flag = ARGS.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!flag) return fallback;
  if (flag === `--${name}`) return true;
  return flag.split("=").slice(1).join("=");
}

function pluginTarget() {
  const override = getFlag("target", null);
  if (override) return path.resolve(String(override));
  return path.join(os.homedir(), ".claude", "plugins", "leads");
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

function install() {
  const target = pluginTarget();
  const force = !!getFlag("force", false);

  if (fs.existsSync(target) && !force) {
    console.error(`Target already exists: ${target}`);
    console.error(`Pass --force to overwrite, or run 'leads uninstall' first.`);
    process.exit(1);
  }

  const items = [".claude-plugin", "commands", "skills", "templates", "CLAUDE.md"];
  for (const item of items) {
    const src = path.join(PKG_ROOT, item);
    if (!fs.existsSync(src)) {
      console.error(`Skipping (missing): ${item}`);
      continue;
    }
    const dest = path.join(target, item);
    if (force && fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
    copyRecursive(src, dest);
  }

  // Bootstrap empty data dirs.
  fs.mkdirSync(path.join(target, "data", "icps"), { recursive: true });
  fs.mkdirSync(path.join(target, "data", "drafts"), { recursive: true });
  fs.mkdirSync(path.join(target, "data", "exports"), { recursive: true });

  console.log(`✓ Installed to ${target}`);
  console.log("");
  console.log("Next steps:");
  console.log("  1. Restart Claude Code (or your agent harness).");
  console.log("  2. Run /icp new in any project to define your Ideal Customer Profile.");
  console.log("  3. Run /find-clients to discover 25 prospects.");
  console.log("");
  console.log("For OpenCode / Hermes / any MCP-compatible harness, see 'leads mcp --help' and mcp-server/README.md.");
}

function uninstall() {
  const target = pluginTarget();
  if (!fs.existsSync(target)) {
    console.log(`Nothing to remove: ${target} doesn't exist.`);
    return;
  }
  fs.rmSync(target, { recursive: true, force: true });
  console.log(`✓ Removed ${target}`);
}

function runMcp() {
  if (ARGS.includes("--help") || ARGS.includes("-h")) {
    console.log("Usage: leads mcp");
    console.log("");
    console.log("Runs the MCP server over stdio. Configure your MCP client to launch this command.");
    console.log("");
    console.log("Environment variables:");
    console.log("  LEADS_DATA_DIR    Default: <installed-plugin>/data");
    console.log("  LEADS_PLUGIN_DIR  Default: <package-root>");
    console.log("");
    console.log("See mcp-server/README.md for client config examples.");
    return;
  }

  const mcpEntry = path.join(PKG_ROOT, "mcp-server", "dist", "index.js");
  if (!fs.existsSync(mcpEntry)) {
    console.error(`MCP server not built: ${mcpEntry}`);
    console.error(`Run 'npm run build' in ${PKG_ROOT} first.`);
    console.error(`(If you installed from npm, the build should already be present — please file an issue.)`);
    process.exit(1);
  }

  const env = Object.assign({}, process.env, { LEADS_PLUGIN_DIR: PKG_ROOT });
  if (!env.LEADS_DATA_DIR) {
    env.LEADS_DATA_DIR = path.join(pluginTarget(), "data");
  }

  const child = spawn(process.execPath, [mcpEntry], { stdio: "inherit", env });
  child.on("exit", (code) => process.exit(code == null ? 0 : code));
  child.on("error", (err) => {
    console.error(`Failed to start MCP server: ${err.message}`);
    process.exit(1);
  });
}

function where() {
  console.log(pluginTarget());
}

function doctor() {
  const target = pluginTarget();
  const checks = [
    ["Package root",       PKG_ROOT,                                              true],
    ["Plugin manifest",    path.join(PKG_ROOT, ".claude-plugin", "plugin.json"),  true],
    ["CLAUDE.md",          path.join(PKG_ROOT, "CLAUDE.md"),                      true],
    ["Commands dir",       path.join(PKG_ROOT, "commands"),                       true],
    ["Skills dir",         path.join(PKG_ROOT, "skills"),                         true],
    ["Templates dir",      path.join(PKG_ROOT, "templates"),                      true],
    ["MCP server built",   path.join(PKG_ROOT, "mcp-server", "dist", "index.js"), false],
    ["Install target",     target,                                                false],
    ["Installed CLAUDE.md", path.join(target, "CLAUDE.md"),                       false],
    ["Installed data dir", path.join(target, "data"),                             false],
  ];

  let exit = 0;
  for (const [label, p, required] of checks) {
    const exists = fs.existsSync(p);
    const mark = exists ? "✓" : required ? "✗" : "·";
    console.log(`  ${mark}  ${label.padEnd(22)} ${p}`);
    if (required && !exists) exit = 1;
  }

  console.log("");
  if (exit === 0) {
    console.log("Doctor: OK. Run 'leads install' if the install target shows '·' (not installed).");
  } else {
    console.log("Doctor: FAIL. Required package files missing — reinstall from npm or re-clone the repo.");
  }
  process.exit(exit);
}

function version() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, "package.json"), "utf8"));
    console.log(pkg.version);
  } catch {
    console.log("unknown");
    process.exit(1);
  }
}

function help() {
  console.log("leads — Lead generator plugin for AI coding agents");
  console.log("");
  console.log("Usage:");
  console.log("  leads <command> [options]");
  console.log("");
  console.log("Commands:");
  for (const [name, desc] of COMMANDS) {
    console.log("  " + name.padEnd(11) + desc);
  }
  console.log("");
  console.log("Options:");
  console.log("  --target=<path>   Override default install location (~/.claude/plugins/leads)");
  console.log("  --force           Overwrite existing install");
  console.log("");
  console.log("Examples:");
  console.log("  leads install                          # install to ~/.claude/plugins/leads/");
  console.log("  leads install --target=./local-leads   # install to a custom path");
  console.log("  leads install --force                  # overwrite existing install");
  console.log("  leads mcp                              # run MCP server (stdio)");
  console.log("  leads doctor                           # diagnose install state");
  console.log("");
  console.log("Docs:");
  console.log("  README.md         Quickstart + command catalogue");
  console.log("  CLAUDE.md         Agent guide + data contracts");
  console.log("  mcp-server/README MCP integration details");
}

function main() {
  const cmd = ARGS[0] || "help";
  switch (cmd) {
    case "install":    return install();
    case "uninstall":  return uninstall();
    case "mcp":        return runMcp();
    case "where":      return where();
    case "doctor":     return doctor();
    case "version":
    case "--version":
    case "-v":         return version();
    case "help":
    case "--help":
    case "-h":         return help();
    default:
      console.error(`Unknown command: ${cmd}`);
      console.error("Run 'leads help' for usage.");
      process.exit(1);
  }
}

main();
