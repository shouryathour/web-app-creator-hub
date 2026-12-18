import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { db, loadLead, must, ok } from "../helpers";

export default defineTool({
  name: "archive_lead",
  title: "Archive or restore a lead",
  description:
    "Remove a lead from the Leads list, CRM and dashboard by archiving it, or bring an archived lead back. Nothing is deleted: its history stays in exports and the Google Sheet backup. Permanent deletion is only possible inside the app.",
  inputSchema: {
    id: z.string().uuid().describe("Lead id from search_leads"),
    archived: z.boolean().describe("true to archive, false to restore"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, archived }, ctx) => {
    const sb = db(ctx);
    const lead = await loadLead(sb, id);
    const rows = must(
      await sb.from("leads").update({ archived, archived_at: archived ? new Date().toISOString() : null }).eq("id", id).select("id"),
    ) as unknown[];
    if (!rows.length) throw new ToolError("You don't have permission to edit this lead.");
    return ok({ id, company_name: lead["company_name"], archived });
  },
});
