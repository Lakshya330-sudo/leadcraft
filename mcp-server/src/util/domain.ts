/**
 * Normalize a URL or domain string to a bare lowercase host with no protocol, www., path, or trailing slash.
 * Mirrors the rule in lead-discovery SKILL.md §4 and lead-enrichment SKILL.md §7.
 */
export function normalizeDomain(input: string): string {
  if (!input) return "";
  let s = input.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, "");
  s = s.replace(/^www\./, "");
  s = s.split("/")[0]!;
  s = s.replace(/[/?#].*$/, "");
  s = s.replace(/:\d+$/, ""); // strip port
  return s;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Today as YYYY-MM-DD in local time. */
export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isISODate(s: string): boolean {
  return ISO_DATE_RE.test(s);
}
