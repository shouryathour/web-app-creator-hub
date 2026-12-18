import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dateArg, db, loadLead, must, noon, ok } from "../helpers";

type Fu = { id: string; sequence_number: number; status: string; channel_id: string | null };

export default defineTool({
  name: "set_followup",
  title: "Complete or schedule a follow-up",
  description:
    "Work a lead's follow-ups the way the Follow-ups page does. Pass sent_on to mark the pending follow-up as sent on that day, and/or next_date to schedule the next one (it moves the pending follow-up, or adds a new one when none is pending).",
  inputSchema: {
    id: z.string().uuid().describe("Lead id from search_leads"),
    sent_on: dateArg("Day the pending follow-up was sent").optional(),
    next_date: dateArg("Date of the next follow-up").optional(),
    note: z.string().max(2000).optional().describe("Note saved on the follow-up being marked sent or scheduled"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: async (a, ctx) => {
    if (!a.sent_on && !a.next_date) throw new ToolError("Pass sent_on, next_date, or both.");
    const sb = db(ctx);
    const lead = await loadLead(sb, a.id);
    const read = async () =>
      (must(await sb.from("lead_followups").select("id,sequence_number,status,channel_id").eq("lead_id", a.id).order("sequence_number")) ?? []) as Fu[];
    let list = await read();
    const out: Record<string, unknown> = { id: a.id, company_name: lead["company_name"] };
    let channel: string | null = (lead["channel_id"] as string | null) ?? null;

    if (a.sent_on) {
      const pending = list.find((f) => f.status === "pending");
      const sent = { status: "sent", sent_at: noon(a.sent_on), ...(a.note ? { notes: a.note } : {}) };
      if (pending) {
        channel = pending.channel_id ?? channel;
        const rows = must(await sb.from("lead_followups").update(sent).eq("id", pending.id).select("id")) as unknown[];
        if (!rows.length) throw new ToolError("You don't have permission to edit follow-ups.");
        out["marked_sent"] = pending.sequence_number;
      } else {
        const seq = Math.max(0, ...list.map((f) => f.sequence_number)) + 1;
        must(await sb.from("lead_followups").insert({ lead_id: a.id, sequence_number: seq, scheduled_date: a.sent_on, channel_id: channel, ...sent }));
        out["marked_sent"] = seq;
      }
      list = await read();
    }
    if (a.next_date) {
      const pending = list.find((f) => f.status === "pending");
      if (pending) {
        must(await sb.from("lead_followups").update({ scheduled_date: a.next_date, ...(a.note && !a.sent_on ? { notes: a.note } : {}) }).eq("id", pending.id));
      } else {
        must(
          await sb.from("lead_followups").insert({
            lead_id: a.id,
            sequence_number: Math.max(0, ...list.map((f) => f.sequence_number)) + 1,
            scheduled_date: a.next_date,
            status: "pending",
            channel_id: channel,
            ...(a.note && !a.sent_on ? { notes: a.note } : {}),
          }),
        );
      }
      out["next_followup"] = a.next_date;
    }
    return ok(out);
  },
});
