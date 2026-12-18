import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { ACTIVITY_FLAGS } from "../../activity-rates";
import { OUTREACH_PREREQUISITES } from "../../outreach-order";
import { dateArg, db, loadLead, must, noon, ok, today } from "../helpers";

const EXTRA = ["whatsapp_message", "x_message", "followup_message", "sample_sent", "sample_viewed"] as const;
const CONTACT = new Set(["email_sent", "linkedin_connection_sent", "linkedin_sent", "instagram_sent", "loom_sent"]);

export default defineTool({
  name: "log_outreach",
  title: "Log outreach on a lead",
  description:
    "Record that something happened on a lead on a given day: email sent/viewed/replied, LinkedIn connection/message/reply, Instagram message/reply, Loom sent/watched, meeting booked, client closed, sample sent/viewed, or a hand-logged WhatsApp, X or extra follow-up message. It ticks the matching box with that date, so the dashboard, Outreach Tracker and activity timeline update. Sending must be logged before a view or reply. Set undo to true to clear a tick made by mistake.",
  inputSchema: {
    id: z.string().uuid().describe("Lead id from search_leads"),
    action: z.enum([...ACTIVITY_FLAGS, ...EXTRA]).describe("What happened"),
    date: dateArg("Day it happened; defaults to today").optional(),
    undo: z.boolean().optional().describe("Clear this tick and its date instead of setting it"),
    reply_sentiment: z.enum(["positive", "negative", "neutral"]).optional().describe("Required feeling for a reply"),
    loom_watch_percent: z.number().int().min(0).max(100).optional().describe("How much of the Loom was watched"),
    platform: z.enum(["email", "linkedin", "instagram", "whatsapp", "x"]).optional().describe("Platform for followup_message"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => {
    const sb = db(ctx);
    const lead = await loadLead(sb, a.id);
    const iso = noon(a.date ?? today());
    const patch: Record<string, unknown> = {};
    const bumpLast = () => {
      const last = typeof lead["last_contacted_at"] === "string" ? lead["last_contacted_at"] : "";
      if (!last || iso > last) patch["last_contacted_at"] = iso;
    };

    if (a.action === "whatsapp_message" || a.action === "x_message" || a.action === "followup_message") {
      if (a.undo) throw new ToolError("Hand-logged messages are removed from the lead's Activity in the app.");
      const platform = a.action === "whatsapp_message" ? "whatsapp" : a.action === "x_message" ? "x" : a.platform;
      if (!platform) throw new ToolError("Pass platform for followup_message.");
      must(
        await sb.from("lead_events").insert({
          lead_id: a.id,
          event_type: "touch",
          occurred_at: iso,
          meta: { platform, kind: a.action === "followup_message" ? "followup" : "first", manual: true, via: "claude" },
          created_by: ctx.getUserId(),
        }),
      );
      bumpLast();
    } else if (a.action === "sample_sent" || a.action === "sample_viewed") {
      const col = `${a.action}_at`;
      if (a.action === "sample_viewed" && !a.undo && !lead["sample_sent_at"]) {
        throw new ToolError("Log sample_sent before sample_viewed.");
      }
      patch[col] = a.undo ? null : iso;
      if (a.action === "sample_sent" && !a.undo) bumpLast();
    } else {
      const flag = a.action;
      if (a.undo) {
        patch[flag] = false;
        patch[`${flag}_at`] = null;
      } else {
        const missing = (OUTREACH_PREREQUISITES[flag] ?? []).filter((r) => lead[r] !== true);
        if (missing.length) throw new ToolError(`Log ${missing.join(" and ")} first, then ${flag}.`);
        patch[flag] = true;
        patch[`${flag}_at`] = iso;
        if (flag.endsWith("_replied")) {
          if (!a.reply_sentiment) throw new ToolError("Pass reply_sentiment (positive, negative or neutral) for a reply.");
          patch["reply_sentiment"] = a.reply_sentiment;
        }
        if (flag === "loom_watched" && a.loom_watch_percent !== undefined) patch["loom_watch_percent"] = a.loom_watch_percent;
        if (CONTACT.has(flag)) bumpLast();
      }
    }
    if (Object.keys(patch).length) {
      const rows = must(await sb.from("leads").update(patch).eq("id", a.id).select("id")) as unknown[];
      if (!rows.length) throw new ToolError("You don't have permission to edit this lead.");
    }
    return ok({ logged: !a.undo, cleared: !!a.undo, id: a.id, action: a.action, date: iso.slice(0, 10) });
  },
});
