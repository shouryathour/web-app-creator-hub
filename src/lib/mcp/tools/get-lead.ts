import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { buildTimeline, platformTouches } from "../../outreach-timeline";
import { db, loadLead, must, ok } from "../helpers";

export default defineTool({
  name: "get_lead",
  title: "Lead details and activity",
  description:
    "Everything about one lead: its fields and notes, people, follow-ups, CRM deal, and the outreach timeline (each email, follow-up, Loom, sample, LinkedIn, Instagram, WhatsApp and X touch with its date and the days since the previous one). Pass the id from search_leads.",
  inputSchema: { id: z.string().uuid().describe("Lead id from search_leads") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    const sb = db(ctx);
    const lead = await loadLead(sb, id);
    const [contacts, followups, events, crm, channels] = await Promise.all([
      sb.from("lead_contacts").select("person_name,job_title,email,emails,linkedin_url,instagram_url,phone,is_primary").eq("lead_id", id).order("order_index"),
      sb.from("lead_followups").select("id,sequence_number,scheduled_date,sent_at,status,notes,channel_id").eq("lead_id", id).order("sequence_number"),
      sb.from("lead_events").select("id,event_type,occurred_at,meta").eq("lead_id", id).eq("event_type", "touch"),
      sb.from("crm_records").select("priority,estimated_value,currency,deal_type,mrr_amount,closed_at,expected_close_date,next_followup_date,notes,stages(name)").eq("lead_id", id).maybeSingle(),
      sb.from("channels").select("id,kind"),
    ]);
    const kinds = new Map(((must(channels) ?? []) as { id: string; kind: string | null }[]).map((c) => [c.id, c.kind]));
    const timeline = buildTimeline({
      lead,
      followups: must(followups) ?? [],
      events: must(events) ?? [],
      channelKind: (cid: string | null) => (cid ? (kinds.get(cid) ?? null) : null),
    } as never);
    return ok({
      lead,
      contacts: must(contacts),
      followups: must(followups),
      crm_deal: must(crm),
      timeline,
      touches_per_platform: platformTouches(timeline),
    });
  },
});
