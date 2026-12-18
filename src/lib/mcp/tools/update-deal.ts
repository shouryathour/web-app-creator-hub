import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dateArg, db, idByName, loadLead, must, noon, ok, today } from "../helpers";

export default defineTool({
  name: "update_deal",
  title: "Update a CRM deal",
  description:
    "Change the CRM deal of a lead that is already in the CRM: stage (by CRM stage name), priority, deal value and currency, monthly amount, next follow-up, expected close date, or notes. Moving to a won or lost stage records the close date. Only the fields you pass change.",
  inputSchema: {
    id: z.string().uuid().describe("Lead id from search_leads"),
    stage: z.string().optional().describe("CRM stage name"),
    priority: z.enum(["low", "medium", "high"]).optional(),
    estimated_value: z.number().min(0).optional().describe("Deal value"),
    currency: z.string().length(3).optional().describe("Currency code such as USD or INR"),
    mrr_amount: z.number().min(0).optional().describe("Monthly amount"),
    next_followup_date: dateArg("Next follow-up date").optional(),
    expected_close_date: dateArg("Expected close date").optional(),
    close_date: dateArg("Close date when moving to a won or lost stage; defaults to today").optional(),
    notes: z.string().max(5000).optional().describe("Replaces the deal's notes"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => {
    const sb = db(ctx);
    const lead = await loadLead(sb, a.id);
    const deal = must(await sb.from("crm_records").select("id").eq("lead_id", a.id).maybeSingle()) as { id: string } | null;
    if (!deal) throw new ToolError(`${String(lead["company_name"])} is not in the CRM yet. Leads enter the CRM when they reply or book a call.`);
    const patch: Record<string, unknown> = {};
    if (a.stage) {
      const stageId = await idByName(sb, "stages", "name", a.stage, { board: "crm" });
      patch["stage_id"] = stageId;
      const st = must(await sb.from("stages").select("is_won,is_lost").eq("id", stageId).maybeSingle()) as { is_won: boolean; is_lost: boolean } | null;
      if (st?.is_won || st?.is_lost) patch["closed_at"] = noon(a.close_date ?? today());
    }
    for (const k of ["priority", "estimated_value", "mrr_amount", "next_followup_date", "expected_close_date", "notes"] as const) {
      if (a[k] !== undefined) patch[k] = a[k];
    }
    if (a.currency) patch["currency"] = a.currency.toUpperCase();
    if (!Object.keys(patch).length) throw new ToolError("Nothing to change: pass at least one field.");
    const rows = must(await sb.from("crm_records").update(patch).eq("id", deal.id).select("id")) as unknown[];
    if (!rows.length) throw new ToolError("You don't have permission to edit CRM deals.");
    return ok({ updated: true, id: a.id, company_name: lead["company_name"], changed: Object.keys(patch) });
  },
});
