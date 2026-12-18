// The Claude connection (MCP server). Callers sign in with their own Buzzspear account,
// and every tool runs as that person, so workspace rules and permissions apply.
import { auth, defineMcp } from "@lovable.dev/mcp-js";
import activityStats from "./tools/activity-stats";
import archiveLead from "./tools/archive-lead";
import createLead from "./tools/create-lead";
import crmOverview from "./tools/crm-overview";
import getLead from "./tools/get-lead";
import listSettings from "./tools/list-settings";
import logOutreach from "./tools/log-outreach";
import searchLeads from "./tools/search-leads";
import setFollowup from "./tools/set-followup";
import updateDeal from "./tools/update-deal";
import updateLead from "./tools/update-lead";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "buzzspear-crm",
  title: "Buzzspear CRM",
  version: "0.1.0",
  instructions:
    "Buzzspear's outreach tracker and CRM. Always take numbers from the tools; never estimate. Outreach numbers count when an action happened, not when the lead was added. Find a lead with search_leads before reading or changing it, and use names (not ids) for stages, channels, sender accounts and countries. Leads are archived, never deleted. Confirm with the user before changing more than a few leads at once.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    activityStats,
    searchLeads,
    getLead,
    crmOverview,
    listSettings,
    createLead,
    updateLead,
    logOutreach,
    setFollowup,
    updateDeal,
    archiveLead,
  ],
});
