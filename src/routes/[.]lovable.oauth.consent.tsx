import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Details = {
  client?: { name?: string | null } | null;
  redirect_url?: string | null;
  redirect_to?: string | null;
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="pro-card w-full max-w-[420px] p-6">{children}</div>
    </main>
  );
}

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // The session lives in the browser, so the server cannot tell who is signed in.
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Connect to Buzzspear | Tracker" },
      { name: "description", content: "Approve an assistant's access to your Buzzspear tracker." },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("This connection link is incomplete. Start again from Claude.");
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { next: location.pathname + location.searchStr } });
  },
  loader: async ({ location }) => {
    const id = new URLSearchParams(location.searchStr).get("authorization_id") ?? "";
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
    if (error) throw new Error(error.message);
    const details = (data ?? {}) as Details;
    const immediate = details.redirect_url ?? details.redirect_to;
    if (immediate && !details.client) throw redirect({ href: immediate });
    return { clientName: details.client?.name ?? null };
  },
  component: Consent,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <Shell>
      <h1 className="text-[18px] font-semibold tracking-tight">This connection request can't be opened</h1>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {error instanceof Error ? error.message : "Something went wrong."} It may have expired. Start the connection
        again from Claude.
      </p>
    </Shell>
  ),
});

function Consent() {
  const { clientName } = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = clientName ?? "This assistant";

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorization_id)
      : await supabase.auth.oauth.denyAuthorization(authorization_id);
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    const d = (data ?? {}) as Details;
    const target = d.redirect_url ?? d.redirect_to;
    if (!target) {
      setBusy(false);
      setError("The connection could not be completed. Start again from Claude.");
      return;
    }
    window.location.href = target;
  }

  return (
    <Shell>
      <h1 className="text-[18px] font-semibold tracking-tight">Connect {name} to Buzzspear</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        {name} will be able to read your leads, outreach numbers and CRM deals, and add, update and archive leads, as
        you. It can only do what your own account is allowed to do.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-negative">
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => void decide(true)}>
          Allow
        </Button>
        <Button className="flex-1" variant="outline" disabled={busy} onClick={() => void decide(false)}>
          Don't allow
        </Button>
      </div>
    </Shell>
  );
}
