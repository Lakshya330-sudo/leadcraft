import { promises as fs } from "node:fs";
import path from "node:path";
import { OUTREACH_JSON, ICPS_DIR, DATA_DIR } from "./paths.js";
import { Icp, IcpSchema, OutreachEvent } from "./schema.js";

/** Read outreach.json, returning {} if missing. */
export async function readOutreach(): Promise<Record<string, OutreachEvent[]>> {
  try {
    const raw = await fs.readFile(OUTREACH_JSON, "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as Record<string, OutreachEvent[]>;
  } catch (err: any) {
    if (err?.code === "ENOENT") return {};
    throw err;
  }
}

/** Atomic write — temp + rename, 2-space indent, numerically-sorted top-level keys. */
export async function writeOutreach(data: Record<string, OutreachEvent[]>): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const sorted: Record<string, OutreachEvent[]> = {};
  for (const k of Object.keys(data).sort((a, b) => Number(a) - Number(b))) {
    sorted[k] = data[k]!;
  }
  const content = JSON.stringify(sorted, null, 2) + "\n";
  const tmp = `${OUTREACH_JSON}.tmp`;
  await fs.writeFile(tmp, content, "utf8");
  await fs.rename(tmp, OUTREACH_JSON);
}

export async function readActiveIcpSlug(): Promise<string | null> {
  const activeFile = path.join(ICPS_DIR, "_active.txt");
  try {
    const raw = await fs.readFile(activeFile, "utf8");
    return raw.trim() || null;
  } catch (err: any) {
    if (err?.code === "ENOENT") return null;
    throw err;
  }
}

export async function writeActiveIcpSlug(slug: string): Promise<void> {
  await fs.mkdir(ICPS_DIR, { recursive: true });
  const activeFile = path.join(ICPS_DIR, "_active.txt");
  const tmp = `${activeFile}.tmp`;
  await fs.writeFile(tmp, slug + "\n", "utf8");
  await fs.rename(tmp, activeFile);
}

export async function readIcp(slug: string): Promise<Icp | null> {
  const file = path.join(ICPS_DIR, `${slug}.json`);
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    const result = IcpSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch (err: any) {
    if (err?.code === "ENOENT") return null;
    throw err;
  }
}

export async function writeIcp(icp: Icp): Promise<void> {
  await fs.mkdir(ICPS_DIR, { recursive: true });
  const file = path.join(ICPS_DIR, `${icp.slug}.json`);
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(icp, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

export async function listIcpSlugs(): Promise<string[]> {
  try {
    const entries = await fs.readdir(ICPS_DIR);
    return entries
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}
