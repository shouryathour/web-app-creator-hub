import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dateArg, db, idByName, must, ok } from "../helpers";

export default defineTool({
  name: "create_lead",
  title: "Add a lead",
  description:
    "Add a new lead (prospect) with its main contact. Refuses when a lead with the same company name or email already exists, unless allow_duplicate is true. Stage, channel, sender account and country are given by name (see list_settings).",
  inputSchema: {
    company_name: z.string().min(1).max(200).describe("Company name"),
    contact_name: z.string().max(200).optional().describe("Main contact's name"),
    job_title: z.string().max(200).optional(),
    email: z.string().email().optional().describe("Main contact's email"),
    linkedin_url: z.string().url().optional().describe("Contact's personal LinkedIn profile"),
    website_url: z.string().url().optional(),
    stage: z.string().optional().describe("Lead stage name"),
    channel: z.string().optional().describe("Channel name"),
    sender_account: z.string().optional().describe("Sender account label"),
    country: z.string().optional().describe("Country name"),
    notes: z.string().max(5000).optional(),
    date_added: dateArg("Date the lead was added; defaults to today").optional(),
    allow_duplicate: z.boolean().optional().describe("Add it even if a matching lead exists"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: async (a, ctx) => {
    const sb = db(ctx);
    if (!a.allow_duplicate) {
      const same = must(await sb.from("leads").select("id,company_name,archived").ilike("company_name", a.company_name.trim().replace(/[%_\\]/g, "\\$&")).limit(5)) as unknown[];
      const byEmail = a.email
        ? (must(await sb.from("lead_contacts").select("lead_id,email").ilike("email", a.email.replace(/[%_\\]/g, "\\$&")).limit(5)) as unknown[])
        : [];
      if (same.length || byEmail.length) {
        throw new ToolError(
          `A matching lead already exists: ${JSON.stringify({ same_company: same, same_email: byEmail })}. Update that lead, or pass allow_duplicate: true.`,
        );
      }
    }
    const lead: Record<string, unknown> = { company_name: a.company_name.trim(), created_by: ctx.getUserId() };
    if (a.contact_name) lead["primary_contact"] = a.contact_name;
    if (a.website_url) lead["website_url"] = a.website_url;
    if (a.notes) lead["research_notes"] = a.notes;
    if (a.date_added) lead["date_added"] = a.date_added;
    if (a.stage) lead["stage_id"] = await idByName(sb, "stages", "name", a.stage, { board: "lead" });
    if (a.channel) lead["channel_id"] = await idByName(sb, "channels", "name", a.channel);
    if (a.sender_account) lead["sender_account_id"] = await idByName(sb, "sender_accounts", "label", a.sender_account);
    if (a.country) lead["country_id"] = await idByName(sb, "countries", "name", a.country);
    const contact: Record<string, unknown> = { order_index: 0, is_primary: true };
    if (a.contact_name) contact["person_name"] = a.contact_name;
    if (a.job_title) contact["job_title"] = a.job_title;
    if (a.email) contact["email"] = a.email;
    if (a.linkedin_url) contact["linkedin_url"] = a.linkedin_url;
    const id = must(await sb.rpc("create_lead", { _lead: lead, _contacts: [contact], _tag_ids: [] })) as string;
    return ok({ created: true, id, company_name: lead["company_name"] });
  },
});
