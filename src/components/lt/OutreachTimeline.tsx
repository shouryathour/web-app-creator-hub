import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { confirmDialog, promptDate } from "@/components/confirm-dialog";
import { DateField } from "@/components/date-field";
import { deleteLeadEventFn } from "@/components/lt/events";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useChannels } from "@/hooks/useLookups";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, todayISO } from "@/lib/format";
import {
  BADGE_PLATFORMS,
  MANUAL_PLATFORMS,
  PLATFORM_LABELS,
  buildTimeline,
  platformTouches,
  type TimelinePlatform,
} from "@/lib/outreach-timeline";
import { invalidateTrackerQueries } from "@/lib/tracker-updates";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;
const LEAD_COLS =
  "id,last_contacted_at,email_sent,email_sent_at,email_viewed_at,email_replied_at,reply_sentiment,loom_sent_at,loom_watched_at,loom_watch_percent,sample_sent_at,sample_viewed_at,linkedin_connection_sent_at,linkedin_sent,linkedin_sent_at,linkedin_replied_at,instagram_sent,instagram_sent_at,instagram_replied_at,meeting_booked_at,client_closed_at";
const FIRST_FLAG: Partial<Record<TimelinePlatform, string>> = {
  email: "email_sent",
  linkedin: "linkedin_sent",
  instagram: "instagram_sent",
};
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();

/** Per-lead outreach timeline: fills itself from the lead's ticks and follow-ups, plus touches logged by hand. */
export function OutreachTimeline({ leadId, canEdit = true }: { leadId: string; canEdit?: boolean }) {
  const qc = useQueryClient();
  const { data: channels } = useChannels();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [platform, setPlatform] = useState<TimelinePlatform>("linkedin");
  const [kind, setKind] = useState<"first" | "followup">("first");
  const [sample, setSample] = useState(false);
  const [viewed, setViewed] = useState(false);
  const [viewedDate, setViewedDate] = useState(todayISO());

  const q = useQuery({
    queryKey: ["lead_detail", "timeline", leadId],
    queryFn: async () => {
      const sb = supabase as any;
      const [lead, followups, events] = await Promise.all([
        sb.from("leads").select(LEAD_COLS).eq("id", leadId).single(),
        sb.from("lead_followups").select("id,sequence_number,sent_at,channel_id").eq("lead_id", leadId).not("sent_at", "is", null),
        sb.from("lead_events").select("id,event_type,occurred_at,meta").eq("lead_id", leadId).eq("event_type", "touch"),
      ]);
      if (lead.error) throw lead.error;
      return { lead: lead.data as Row, followups: (followups.data ?? []) as Row[], events: (events.data ?? []) as Row[] };
    },
  });

  const done = () => {
    void q.refetch();
    void invalidateTrackerQueries(qc, ["leads", "lead_events"]);
  };

  const items = q.data
    ? buildTimeline({
        ...q.data,
        channelKind: (id) => (channels ?? []).find((c) => c.id === id)?.kind ?? null,
      })
    : [];
  const touches = platformTouches(items);

  const save = async () => {
    const lead = q.data?.lead;
    if (!lead || !date) return;
    setBusy(true);
    try {
      const sb = supabase as any;
      const iso = noon(date);
      const flag = kind === "first" ? FIRST_FLAG[platform] : undefined;
      let ticked = false;
      if (flag && lead[flag] !== true) {
        const { error } = await sb.from("leads").update({ [flag]: true, [`${flag}_at`]: iso }).eq("id", leadId);
        ticked = !error;
      }
      if (!ticked) {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await sb.from("lead_events").insert({
          lead_id: leadId,
          event_type: "touch",
          occurred_at: iso,
          meta: { platform, kind, manual: true },
          created_by: u.user?.id ?? null,
        });
        if (error) throw error;
      }
      const patch: Row = {};
      const last = typeof lead["last_contacted_at"] === "string" ? lead["last_contacted_at"] : "";
      if (!last || iso > last) patch["last_contacted_at"] = iso;
      if (sample) {
        if (!lead["sample_sent_at"]) patch["sample_sent_at"] = iso;
        if (viewed && viewedDate) patch["sample_viewed_at"] = noon(viewedDate);
      }
      if (Object.keys(patch).length) {
        const { error } = await sb.from("leads").update(patch).eq("id", leadId);
        if (error) throw error;
      }
      toast.success(`${PLATFORM_LABELS[platform]} outreach logged`);
      setAdding(false);
      setSample(false);
      setViewed(false);
      done();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save this entry");
    } finally {
      setBusy(false);
    }
  };

  const markSampleViewed = async () => {
    const day = await promptDate("When did they view the sample?");
    if (!day) return;
    const { error } = await (supabase as any).from("leads").update({ sample_viewed_at: noon(day) }).eq("id", leadId);
    if (error) return void toast.error(error.message);
    done();
  };

  const removeTouch = async (eventId: string, label: string) => {
    if (!(await confirmDialog(`Delete "${label}" from this timeline?`))) return;
    try {
      await deleteLeadEventFn({ id: eventId });
      done();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete this entry");
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {BADGE_PLATFORMS.map((p) => {
          const n = touches[p] ?? 0;
          return (
            <span
              key={p}
              title={n ? `Reached out ${n} time${n === 1 ? "" : "s"} on ${PLATFORM_LABELS[p]}` : `Not tried on ${PLATFORM_LABELS[p]} yet`}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11.5px] font-medium",
                n ? "border-positive/40 bg-positive/10 text-positive" : "border-border text-muted-foreground",
              )}
            >
              {PLATFORM_LABELS[p]}
              {n ? ` ${n}` : ""}
            </span>
          );
        })}
        {canEdit && !adding && (
          <Button size="sm" variant="ghost" className="ml-auto h-7 text-[12px]" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" /> Add
          </Button>
        )}
      </div>

      {adding && (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-border p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <DateField value={date} onChange={setDate} />
            <Select value={platform} onValueChange={(v) => setPlatform(v as TimelinePlatform)}>
              <SelectTrigger className="h-8 w-[120px] text-[13px]" aria-label="Platform">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[100]">
                {MANUAL_PLATFORMS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PLATFORM_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={kind} onValueChange={(v) => setKind(v as "first" | "followup")}>
              <SelectTrigger className="h-8 w-[130px] text-[13px]" aria-label="Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[100]">
                <SelectItem value="first">First message</SelectItem>
                <SelectItem value="followup">Follow-up</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <Checkbox checked={sample} onCheckedChange={(v) => setSample(v === true)} /> Sample sent
          </label>
          {sample && (
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <label className="flex items-center gap-2">
                <Checkbox checked={viewed} onCheckedChange={(v) => setViewed(v === true)} /> They viewed it
              </label>
              {viewed && <DateField value={viewedDate} onChange={setViewedDate} />}
            </div>
          )}
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="ghost" className="h-7 text-[12px]" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button size="sm" className="h-7 text-[12px]" disabled={busy || !date} onClick={() => void save()}>
              Save
            </Button>
          </div>
        </div>
      )}

      {q.isLoading ? (
        <div className="label-text">Loading...</div>
      ) : items.length === 0 ? (
        <div className="text-[13px] text-muted-foreground">No outreach yet.</div>
      ) : (
        <ol className="flex flex-col">
          {items.map((it) => (
            <li key={it.key} className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-border/60 py-1.5 text-[13px] last:border-0">
              <div className="min-w-0">
                <span className={cn("font-medium", it.positive && "text-positive")}>
                  {it.label}
                  {it.detail ? <span className="ml-1.5 capitalize">{it.detail}</span> : null}
                </span>
                {it.viewedAt !== undefined &&
                  (it.viewedAt ? (
                    <span className="ml-2 text-[12px] text-positive">Viewed {fmtDate(it.viewedAt)}</span>
                  ) : it.platform === "sample" && canEdit ? (
                    <button type="button" className="ml-2 text-[12px] text-muted-foreground underline underline-offset-2 hover:text-foreground" onClick={() => void markSampleViewed()}>
                      Not viewed yet · mark viewed
                    </button>
                  ) : (
                    <span className="ml-2 text-[12px] text-muted-foreground">Not viewed yet</span>
                  ))}
              </div>
              <div className="flex items-center gap-2 text-right">
                {it.gapDays != null && (
                  <span className="text-[11.5px] text-muted-foreground">
                    {it.gapDays === 0 ? "same day" : `${it.gapDays} day${it.gapDays === 1 ? "" : "s"} later`}
                  </span>
                )}
                <span className="label-text shrink-0">{fmtDate(it.at)}</span>
                {it.eventId && canEdit && (
                  <button type="button" aria-label={`Delete ${it.label}`} className="text-muted-foreground hover:text-negative" onClick={() => void removeTouch(it.eventId!, it.label)}>
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
