import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DateField } from "@/components/date-field";
import { invalidateTrackerQueries } from "@/lib/tracker-updates";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate } from "@/lib/format";
import { Checkbox } from "@/components/ui/checkbox";
import { OutreachTimeline } from "@/components/lt/OutreachTimeline";
import { SenderAccountSelect } from "@/components/peek/SenderAccountSelect";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === "" || children === false) return null;
  return (
    <div className="grid grid-cols-[130px_1fr] items-center gap-2 py-1 text-[13px]">
      <div className="text-muted-foreground">{label}</div>
      <div className="min-w-0 truncate">{children || <span className="text-muted-foreground">Empty</span>}</div>
    </div>
  );
}

function CopyText({ value }: { value: string | null }) {
  if (!value) return <span className="text-muted-foreground">Empty</span>;
  return (
    <span className="flex items-center gap-1.5">
      <span className="truncate">{value}</span>
      <button type="button" aria-label="Copy" className="text-muted-foreground hover:text-foreground"
        onClick={() => { navigator.clipboard.writeText(value); toast.success("Copied"); }}>
        <Copy className="size-3" />
      </button>
    </span>
  );
}

const d = (v?: string | null) => (v ? fmtDate(v) : null);

export function LeadPeek({ leadId, onClose }: { leadId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["leads", "peek", leadId],
    enabled: !!leadId,
    queryFn: async () => {
      const sb = supabase as any;
      const { data: lead, error } = await sb
        .from("leads")
        .select("*, stages:stage_id(name), channels:channel_id(name), sender_accounts:sender_account_id(*)")
        .eq("id", leadId)
        .single();
      if (error) throw error;
      const [contacts, followups, events, crm] = await Promise.all([
        sb.from("lead_contacts").select("*").eq("lead_id", leadId).order("is_primary", { ascending: false }).order("order_index"),
        sb.from("lead_followups").select("*").eq("lead_id", leadId).order("sequence_number"),
        Promise.resolve({ data: [] }),
        sb.from("crm_records").select("id").eq("lead_id", leadId).maybeSingle(),
      ]);
      return { lead, contacts: contacts.data ?? [], followups: followups.data ?? [], events: events.data ?? [], crmId: crm.data?.id ?? null };
    },
  });

  const data = q.data;
  const lead = data?.lead;
  const primary = data?.contacts?.[0];
  const sent = (data?.followups ?? []).filter((f: any) => f.sent_at);
  const lastOutreach = lead
    ? [lead.email_sent_at, lead.last_contacted_at, ...sent.map((f: any) => f.sent_at)]
        .filter(Boolean).sort((a: string, b: string) => +new Date(b) - +new Date(a))[0]
    : null;
  const saveLastOutreach = async (v: string) => {
    if (!lead) return;
    const iso = v ? new Date(`${v}T12:00:00`).toISOString() : null;
    const { error } = await (supabase as any).from("leads").update({ last_contacted_at: iso }).eq("id", lead.id);
    if (error) return toast.error(error.message);
    toast.success("Last outreach updated");
    invalidateTrackerQueries(qc, ["leads", "crm_records"]);
    q.refetch();
  };
  const nextDue =
    (data?.followups ?? []).find((f: any) => !f.sent_at && f.status === "pending" && f.scheduled_date)?.scheduled_date ?? lead?.next_followup_date;
  const setVerified = async (v: boolean) => {
    if (!lead) return;
    const { data: u } = await supabase.auth.getUser();
    const patch = v
      ? { verified: true, verified_at: new Date().toISOString(), verified_by: u.user?.id ?? null }
      : { verified: false, verified_at: null, verified_by: null };
    const { error } = await (supabase as any).from("leads").update(patch).eq("id", lead.id);
    if (error) return toast.error(error.message);
    invalidateTrackerQueries(qc, ["leads"]);
    q.refetch();
  };

  return (
    <Sheet open={!!leadId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[440px]">
        {q.isError ? (
          <div className="p-4 text-[13px] text-destructive">Could not load this lead.</div>
        ) : !lead ? (
          <div className="label-text p-4">Loading...</div>
        ) : (
          <div className="space-y-5">
            <SheetHeader>
              <SheetTitle className="text-[20px]">{lead.company_name}</SheetTitle>
              {(lead.archived || data?.crmId) && (
                <div className="label-text">{[lead.archived ? "Archived" : "", data?.crmId ? "In CRM" : ""].filter(Boolean).join(" · ")}</div>
              )}
            </SheetHeader>

            <div>
              <Row label="Stage">{lead.stages?.name}</Row>
              <Row label="Priority">{lead.priority ? <span className="capitalize">{lead.priority}</span> : null}</Row>
              <Row label="Next follow-up">{d(nextDue)}</Row>
              <Row label="Follow-ups done">{`${sent.length} of ${data!.followups.length}`}</Row>
              <Row label="Last reach-out">
                <DateField className="h-7" value={lastOutreach ? String(lastOutreach).slice(0, 10) : ""} onChange={saveLastOutreach} />
              </Row>
              <Row label="Verified">
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={!!lead.verified}
                    onCheckedChange={(v) => void setVerified(v === true)}
                    className={lead.verified ? "border-positive data-[state=checked]:bg-positive data-[state=checked]:text-white" : ""}
                  />
                  <span className={lead.verified ? "text-positive" : "text-muted-foreground"}>{lead.verified ? "Verified" : "Not verified"}</span>
                </label>
              </Row>
            </div>

            <div>
              <div className="label-text mb-1">Contact</div>
              <Row label="Company">{lead.company_name}</Row>
              <Row label="Name">{primary?.person_name ?? lead.primary_contact}</Row>
              <Row label="Email">{primary?.email ? <CopyText value={primary.email} /> : null}</Row>
              <Row label="LinkedIn">
                {primary?.linkedin_url ? (
                  <a href={primary.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-primary">
                    Open LinkedIn <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </Row>
              <Row label="Channel">{lead.channels?.name}</Row>
              <Row label="Sender account"><SenderAccountSelect leadId={lead.id} accountId={lead.sender_account_id ?? null} /></Row>
            </div>

            <div>
              <div className="label-text mb-1.5">Outreach</div>
              <OutreachTimeline leadId={lead.id} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline">
                <a href={`/lt/leads/${lead.id}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" /> Open Lead Tracker
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={data?.crmId ? `/crm/records/${data.crmId}` : `/lt/leads/${lead.id}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" /> Open full page
                </a>
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
