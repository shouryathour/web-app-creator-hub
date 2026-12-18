<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Google Sheet backup logic lives only in src/lib/sheet-backup.server.ts (config in app_settings key google_sheet_backup); server fns and the hourly /api/public/jobs/sheet-backup route call it, so manual and automatic backups never diverge.
- Tracker change-to-query mappings live in src/lib/tracker-updates.ts and are shared by save actions and realtime subscriptions so every affected view refreshes consistently.
- Private profile pictures are stored as avatars/<user-id>/<file> and rendered through ProfileImage with expiring signed URLs, so uploads never require public storage.
- Outreach activity windows are resolved in src/lib/activity-rates.ts from each flag's timestamp; creation dates never substitute for missing event dates.
- Shared outreach rate numerators and denominators live in src/lib/outreach-metrics.ts and are tested independently of rendering.
- Task owner selectors normalize empty and Unassigned values with taskAssignee before writes, because assignee_id accepts UUIDs or null only.
- Follow-up deletion/renumbering and selecting a primary contact use SECURITY INVOKER database functions so each change is atomic and respects workspace RLS.
- Full CSV exports read ordered pages with collectExportPages so the Data API row cap cannot silently truncate the file.
- CRM auto-push rules live only in the SQL function crm_auto_push (called from lead triggers), so imports, edits and stage changes all follow the same rule.
- New sign-ups get an access_requests row instead of a workspace; only the owner approves (approve_access) or removes (removeAccessRequest server fn bans the account), because the app is team-only.
- Paired outreach checkbox controls share outreachCheckChange; unticking clears the flag/date without browser confirmation so corrections work inside embedded previews.
- Outreach prerequisites live in src/lib/outreach-order.ts and are enforced by a final database validation trigger; existing inconsistent ticks remain clearable without inventing missing activity.
- Stage automation infers outreach only on stage-only changes and honors sending prerequisites; email actions never infer another platform and replies never invent views.
- Multi-lead list views (CRM deals, to-dos, activity) exclude archived leads through excludeArchivedLeads and LEAD_INNER_EMBED in src/lib/lead-scope.ts (a plain lead embed makes the filter a no-op, so the embed must stay inner); CSV exports and Sheet backups intentionally keep archived rows.
- Confirmations and date questions use confirmDialog/promptDate from src/components/confirm-dialog.tsx (host mounted in __root); never window.confirm/prompt, because browser pop-ups look broken inside the app.
- Lead notes live only in leads.research_notes (shown as "Notes"); a trigger folds any additional_notes write into it so imports and old tools never hide text.
- Close-month earnings use src/lib/monthly-earnings.ts rather than contract scheduling helpers, so monthly charts and client breakdowns share exact amounts without inventing future payments; money edits reuse existing CRM fields.
- All date inputs use DateField from src/components/date-field.tsx (popover calendar); never native type="date", so every picker looks the same.
- Ask AI chat streams from src/routes/api/ai/chat.ts with the user's ANTHROPIC_API_KEY; its read-only tools live in src/lib/ai-chat.server.ts and run on the caller's own database client so workspace rules and permissions apply.
- "Prospect N" numbers are display-only, computed by public.prospect_numbers() (date-added order); lead_code stays the stored identifier.
- Per-lead outreach timelines are built only by src/lib/outreach-timeline.ts from lead tick dates and sent follow-ups; hand-logged touches are lead_events rows of type "touch" (meta.platform/kind), so every panel shows the same lines and gaps.
- The Claude connection (MCP server at /mcp) lives only in src/lib/mcp (one tool per file, registered in index.ts); tools run on the caller's own OAuth token via supabaseForUser, never a service key, and read tools wrap buildTools from ai-chat.server.ts so Claude and Ask AI report identical numbers. Leads are archived through it, never deleted.
