# Lead side panel, simpler Activity, faster Follow-ups

Nothing is deleted. All leads, ticks, dates and old history stay saved.

## 1. Side panel in the Leads list
- One click on a lead in the Leads list opens the same right-hand panel the CRM Records page has. Today that click opens the full page instead.
- The panel keeps its two buttons (Open Lead Tracker, Open full page), and your Settings choice "side panel or new tab" keeps working.
- The Verified tick is added to the panel, so you can verify without opening the full page.
- The panel shows, top to bottom: stage, priority, next follow-up, follow-ups done, last reach-out; then the person (company, contact name, email, a LinkedIn link that opens their profile in a new tab, sender account); then the outreach timeline from section 2.
- Rows with nothing filled in stay hidden, as they do today.

## 2. Activity becomes a small outreach timeline
What you see on each lead (full page and side panel):

```text
Email sent              16 Nov
Follow-up 1             19 Nov   3 days later
Follow-up 2             24 Nov   5 days later
Loom sent               26 Nov   2 days later
Loom watched  75%       01 Dec   5 days later   (green)
Instagram DM            04 Dec   3 days later   (added by hand)
```

- Only real outreach shows: emails, follow-ups, Loom sent, Loom watched (green, with the watch percentage), sample sent and viewed, LinkedIn, Instagram, replies, meetings.
- Each line shows how many days passed since the line before it.
- Email, follow-ups and Loom fill in on their own from the ticks you already use. No double entry.
- Email lines show whether it was viewed: "Viewed 18 Nov" in green, or "Not viewed yet" in grey.
- A small row of platform badges sits above the timeline: Email, LinkedIn, Instagram, WhatsApp, X, Loom. Platforms already used are lit and show how many touches; unused ones are grey, so you can see at a glance where to reach out next.
- LinkedIn, Instagram, WhatsApp and X are added by hand with an Add button: date, platform, first message or follow-up, sample sent yes/no, and if yes, viewed yes/no with the date.
- Adding a line by hand also ticks the matching box on the lead, sets Last contacted and counts in the Outreach Tracker and dashboard.
- Lines like "stage changed", "lead created" and "status changed" leave this view. They stay saved under a closed "Older history" link at the bottom.

## 3. Faster Follow-ups page
- "Done" marks the follow-up sent and straight away asks when the next one is: 3, 5 or 7 days, or pick a date.
- Click the date in a row to change it there, without opening the lead.
- Clicking the company name opens the side panel.

## Technical details
- `useLeadPeek` in `src/components/lt/events.tsx` currently sets `window.location.href`; point it at `openLeadPeek` from `src/lib/peek.ts` (through `peekClick` rules so the tab setting applies).
- New shared `OutreachTimeline` component used by `ActivityCard` in `lt.leads.$id.tsx`, `LeadPeek` and `DealPeek`. It reads `lead_events`, keeps an allow-list of outreach event types, sorts by `occurred_at`, and computes day gaps in a small tested helper in `src/lib`.
- Loom percentage comes from `leads.loom_watch_percent`; sample link from `leads.sample_url`.
- Schema: add nullable `sample_sent_at`, `sample_viewed`, `sample_viewed_at` to `leads`, and include them in export, import and the Sheet backup.
- Manual add reuses `useEventActions().add`, which already sets the matching lead flag through `EVENT_FLAG_FIELDS`; prerequisites in `src/lib/outreach-order.ts` still apply. Add `instagram_followup` / `linkedin_followup` style entries via `meta` (platform + kind) rather than new flags.
- Follow-ups: extend `lt.followups.tsx` mark-sent with a next-date step (`promptDate` plus quick-day buttons) and an inline `DateField` per row; refresh through `invalidateTrackerQueries`.
- WhatsApp and X have no tick boxes on a lead today, so they are stored only as hand-added timeline lines (`lead_events` with `meta.platform`); they update Last contacted but add no new tick columns.
- No changes to triggers that log history, and no rows removed from `lead_events`.
