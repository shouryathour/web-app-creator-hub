import { expect, test } from "bun:test";
import { buildTimeline, platformTouches } from "../src/lib/outreach-timeline";

const lead = {
  email_sent_at: "2026-11-16T12:00:00Z",
  email_viewed_at: null,
  loom_sent_at: "2026-11-26T12:00:00Z",
  loom_watched_at: "2026-12-01T12:00:00Z",
  loom_watch_percent: 75,
};
const followups = [
  { id: "a", sequence_number: 1, sent_at: "2026-11-19T12:00:00Z", channel_id: null },
  { id: "b", sequence_number: 2, sent_at: "2026-11-24T12:00:00Z", channel_id: null },
  { id: "c", sequence_number: 3, sent_at: null, channel_id: null },
];
const events = [
  { id: "e1", event_type: "touch", occurred_at: "2026-12-04T12:00:00Z", meta: { platform: "instagram", kind: "first", manual: true } },
  { id: "e2", event_type: "stage_changed", occurred_at: "2026-12-05T12:00:00Z", meta: {} },
];

test("timeline is ordered by date with days since the previous line", () => {
  const t = buildTimeline({ lead, followups, events });
  expect(t.map((i) => i.label)).toEqual(["Email sent", "Follow-up 1", "Follow-up 2", "Loom sent", "Loom watched", "Instagram message"]);
  expect(t.map((i) => i.gapDays)).toEqual([null, 3, 5, 2, 5, 3]);
});
test("email shows not viewed yet, loom watched shows the percentage", () => {
  const t = buildTimeline({ lead, followups, events });
  expect(t[0]!.viewedAt).toBeNull();
  expect(t[4]!.detail).toBe("75%");
  expect(t[4]!.positive).toBe(true);
});
test("stage changes and unsent follow-ups never appear", () => {
  const t = buildTimeline({ lead, followups, events });
  expect(t.some((i) => i.label.includes("Stage") || i.label === "Follow-up 3")).toBe(false);
});
test("platform touches count only our own outreach", () => {
  const c = platformTouches(buildTimeline({ lead, followups, events }));
  expect(c).toEqual({ email: 3, loom: 1, instagram: 1 });
});
