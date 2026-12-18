import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dateArg, db, idByName, loadLead, must, ok, today } from "../helpers";

export default defineTool({
  name: "update_lead",
  title: "Update a lead",
  description:
    "Change a lead's details: company, main contact name, stage, channel, sender account, country, priority, links, next follow-up date, verified tick, or add a dated note. Only the fields you pass change. Use log_outreach for sent/viewed/replied ticks and archive_lead to archive.",
  inputSchema: {
    id: z.string().uuid().describe("Lead id from search_leads"),
    company_name: z.string().min(1).max(200).optional(),
    contact_name: z.string().max(200).optional(),
    stage: z.string().optional().describe("Lead stage name"),
    channel: z.string().optional(),
    sender_account: z.string().optional(),
    country: z.string().optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    website_url: z.string().url().optional(),
    loom_url: z.string().url().optional(),
    sample_url: z.string().url().optional(),
    content_audit_url: z.string().url().optional(),
    next_followup_date: dateArg("Next follow-up date").optional(),
    verified: z.boolean().optional().describe("Mark the lead verified or not verified"),
    add_note: z.string().max(5000).optional().describe("Text added to the lead's Notes with today's date; existing notes are kept"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: async (a, ctx) => {
    const sb = db(ctx);
    const lead = await loadLead(sb, a.id);
    const patch: Record<string, unknown> = {};
    if (a.company_name) patch["company_name"] = a.company_name.trim();
    if (a.contact_name !== undefined) patch["primary_contact"] = a.contact_name;
    if (a.stage) patch["stage_id"] = await idByName(sb, "stages", "name", a.stage, { board: "lead" });
    if (a.channel) patch["channel_id"] = await idByName(sb, "channels", "name", a.channel);
    if (a.sender_account) patch["sender_account_id"] = await idByName(sb, "sender_accounts", "label", a.sender_account);
    if (a.country) patch["country_id"] = await idByName(sb, "countries", "name", a.country);
    for (const k of ["priority", "website_url", "loom_url", "sample_url", "content_audit_url", "next_followup_date"] as const) {
      if (a[k] !== undefined) patch[k] = a[k];
    }
    if (a.verified !== undefined) {
      patch["verified"] = a.verified;
      patch["verified_at"] = a.verified ? new Date().toISOString() : null;
      patch["verified_by"] = a.verified ? ctx.getUserId() : null;
    }
    if (a.add_note) {
      const old = typeof lead["research_notes"] === "string" ? lead["research_notes"].trim() : "";
      patch["research_notes"] = `${old ? `${old}\n\n` : ""}[${today()}] ${a.add_note.trim()}`;
    }
    if (!Object.keys(patch).length) throw new ToolError("Nothing to change: pass at least one field.");
    const rows = must(await sb.from("leads").update(patch).eq("id", a.id).select("id")) as unknown[];
    if (!rows.length) throw new ToolError("You don't have permission to edit this lead.");
    return ok({ updated: true, id: a.id, changed: Object.keys(patch) });
  },
});
