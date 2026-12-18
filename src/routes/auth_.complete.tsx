import { useEffect, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Loading } from "@/components/live/kit";
import { takeReturnPath } from "@/lib/oauth-return-path";

export const Route = createFileRoute("/auth_/complete")({
  head: () => ({ meta: [{ title: "Signing in | Tracker | Buzzspear" },
      { name: "description", content: "Complete your Buzzspear account sign-in." },
      { property: "og:title", content: "Signing in | Tracker | Buzzspear" },
      { property: "og:description", content: "Complete your Buzzspear account sign-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ] }),
  component: AuthComplete,
});

function AuthComplete() {
  const navigate = useNavigate();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const tokenHash = params.get("token_hash");
    window.history.replaceState(null, "", window.location.pathname);
    if (!tokenHash) {
      void navigate({ to: "/auth", search: { google_error: "failed" } });
      return;
    }
    void supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" }).then(({ error }) => {
      if (error) {
        console.error("Google sign-in: session exchange failed", error);
        void navigate({ to: "/auth", search: { google_error: "failed" } });
        return;
      }
      const back = takeReturnPath();
      if (back) return window.location.assign(back);
      void navigate({ to: "/modules" });
    });
  }, [navigate]);

  return <Loading page />;
}
