/** Builds the small per-lead outreach timeline from the lead's ticks, sent follow-ups and hand-logged touches. */
export type TimelinePlatform = "email" | "linkedin" | "instagram" | "whatsapp" | "x" | "loom" | "sample" | "other";

export const PLATFORM_LABELS: Record<TimelinePlatform, string> = {
  email: "Email",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  x: "X",
  loom: "Loom",
  sample: "Sample",
  other: "Other",
};
/** Platforms shown as badges above the timeline, in order. */
export const BADGE_PLATFORMS: TimelinePlatform[] = ["email", "linkedin", "instagram", "whatsapp", "x", "loom"];
/** Platforms that can be logged by hand. */
export const MANUAL_PLATFORMS: TimelinePlatform[] = ["linkedin", "instagram", "whatsapp", "x", "email"];

export type TimelineItem = {
  key: string;
  at: string;
  label: string;
  platform: TimelinePlatform;
  /** We reached out (counts as a touch); false for views, replies and meetings. */
  outbound: boolean;
  positive?: boolean;
  /** undefined: not applicable. null: sent but not viewed yet. string: viewed on that date. */
  viewedAt?: string | null;
  detail?: string;
  /** Set for hand-logged lines, which can be deleted. */
  eventId?: string;
  gapDays: number | null;
};

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

export function dayGap(fromIso: string, toIso: string) {
  const a = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function asPlatform(v: unknown): TimelinePlatform {
  const s = String(v ?? "").toLowerCase();
  return s in PLATFORM_LABELS ? (s as TimelinePlatform) : "other";
}

export function buildTimeline(input: {
  lead: Row;
  followups: Row[];
  events: Row[];
  /** Maps a channel id to its kind (email, linkedin, instagram, other). */
  channelKind?: (id: string | null) => string | null;
}): TimelineItem[] {
  const { lead, followups, events, channelKind } = input;
  const items: Omit<TimelineItem, "gapDays">[] = [];
  const push = (field: string, label: string, platform: TimelinePlatform, extra: Partial<TimelineItem> = {}) => {
    const at = str(lead[field]);
    if (at) items.push({ key: field, at, label, platform, outbound: true, ...extra });
  };

  push("email_sent_at", "Email sent", "email", { viewedAt: str(lead["email_viewed_at"]) });
  const mood = str(lead["reply_sentiment"]);
  push("email_replied_at", "Email reply", "email", { outbound: false, positive: true, ...(mood ? { detail: mood } : {}) });
  push("loom_sent_at", "Loom sent", "loom");
  const pct = lead["loom_watch_percent"];
  push("loom_watched_at", "Loom watched", "loom", {
    outbound: false,
    positive: true,
    ...(typeof pct === "number" ? { detail: `${pct}%` } : {}),
  });
  push("sample_sent_at", "Sample sent", "sample", { viewedAt: str(lead["sample_viewed_at"]) });
  push("linkedin_connection_sent_at", "LinkedIn connection request", "linkedin");
  push("linkedin_sent_at", "LinkedIn message", "linkedin");
  push("linkedin_replied_at", "LinkedIn reply", "linkedin", { outbound: false, positive: true });
  push("instagram_sent_at", "Instagram DM", "instagram");
  push("instagram_replied_at", "Instagram reply", "instagram", { outbound: false, positive: true });
  push("meeting_booked_at", "Call booked", "other", { outbound: false, positive: true });
  push("client_closed_at", "Client closed", "other", { outbound: false, positive: true });

  for (const f of followups) {
    const at = str(f["sent_at"]);
    if (!at) continue;
    const kind = channelKind?.(str(f["channel_id"])) ?? null;
    const platform = kind && kind !== "other" ? asPlatform(kind) : "email";
    items.push({
      key: `fu-${String(f["id"])}`,
      at,
      label: `Follow-up ${String(f["sequence_number"] ?? "")}`.trim(),
      platform,
      outbound: true,
    });
  }

  for (const e of events) {
    const meta = (e["meta"] && typeof e["meta"] === "object" ? e["meta"] : {}) as Row;
    const at = str(e["occurred_at"]);
    if (e["event_type"] !== "touch" || !at) continue;
    const platform = asPlatform(meta["platform"]);
    items.push({
      key: `ev-${String(e["id"])}`,
      at,
      label: `${PLATFORM_LABELS[platform]} ${meta["kind"] === "followup" ? "follow-up" : "message"}`,
      platform,
      outbound: true,
      eventId: String(e["id"]),
    });
  }

  items.sort((a, b) => a.at.localeCompare(b.at));
  return items.map((it, i) => ({ ...it, gapDays: i === 0 ? null : dayGap(items[i - 1]!.at, it.at) }));
}

/** How many times we reached out on each platform. */
export function platformTouches(items: TimelineItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) if (it.outbound) out[it.platform] = (out[it.platform] ?? 0) + 1;
  return out;
}
