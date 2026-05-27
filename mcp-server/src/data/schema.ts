import { z } from "zod";

// Canonical column order — must match CLAUDE.md §2 exactly.
export const LEAD_COLUMNS = [
  "id",
  "company",
  "domain",
  "country",
  "size_hint",
  "contact_page_url",
  "description",
  "fit_score",
  "fit_notes",
  "decision_maker_name",
  "decision_maker_title",
  "decision_maker_email",
  "decision_maker_source",
  "source_url",
  "status",
  "last_contacted_at",
  "last_enriched_at",
  "icp_slug",
  "notes",
] as const;

export type LeadColumn = (typeof LEAD_COLUMNS)[number];

export const SIZE_HINTS = ["solo", "2-10", "11-50", "51-200", "201-1000", "1000+", "unknown"] as const;
export const STATUSES = ["new", "enriched", "drafted", "sent", "opened", "replied", "booked", "lost", "nurture"] as const;

export const LeadSchema = z.object({
  id: z.number().int().positive(),
  company: z.string(),
  domain: z.string(),
  country: z.string().default(""),
  size_hint: z.string().default(""),
  contact_page_url: z.string().default(""),
  description: z.string().default(""),
  fit_score: z.union([z.number().int().min(0).max(100), z.literal("")]).default(""),
  fit_notes: z.string().default(""),
  decision_maker_name: z.string().default(""),
  decision_maker_title: z.string().default(""),
  decision_maker_email: z.string().default(""),
  decision_maker_source: z.string().default(""),
  source_url: z.string().default(""),
  status: z.enum(STATUSES).default("new"),
  last_contacted_at: z.string().default(""),
  last_enriched_at: z.string().default(""),
  icp_slug: z.string().default(""),
  notes: z.string().default(""),
});

export type Lead = z.infer<typeof LeadSchema>;

// Partial lead for upsert — only id required when updating; for insert id is auto-assigned.
export const LeadUpsertSchema = LeadSchema.partial().extend({
  id: z.number().int().positive().optional(),
});

export type LeadUpsert = z.infer<typeof LeadUpsertSchema>;

// State transitions enforced by outreach-tracking SKILL.md §1.
export const VALID_TRANSITIONS: Record<string, string[]> = {
  new: ["enriched", "drafted"],
  enriched: ["drafted"],
  drafted: ["sent"],
  sent: ["opened", "replied", "lost", "nurture"],
  opened: ["replied", "lost", "nurture"],
  replied: ["booked", "lost", "nurture"],
  booked: ["lost"],
  lost: ["replied"],
  nurture: ["replied"],
};

export function isValidTransition(from: string, to: string): boolean {
  return (VALID_TRANSITIONS[from] ?? []).includes(to);
}

export const EVENT_KINDS = [
  "draft",
  "sent",
  "opened",
  "follow-up",
  "replied",
  "booked",
  "lost",
  "nurture",
  "linkedin-dm",
  "reply-draft",
  "auto-reply",
  "merge",
] as const;

export const OutreachEventSchema = z.object({
  kind: z.enum(EVENT_KINDS),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD"),
  channel: z.enum(["email", "linkedin", "twitter", "phone", "other", "system"]).default("email"),
  notes: z.string().max(200).default(""),
  variant: z.string().optional(),
  day: z.number().int().optional(),
  file: z.string().optional(),
});

export type OutreachEvent = z.infer<typeof OutreachEventSchema>;

export const IcpSchema = z.object({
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
  created_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updated_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type Icp = z.infer<typeof IcpSchema>;
