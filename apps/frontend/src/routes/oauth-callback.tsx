import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { setToken } from "@/lib/api";

export const Route = createFileRoute("/oauth-callback")({
  component: OAuthCallback,
});

function OAuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(
      window.location.hash.slice(1) || window.location.search.slice(1),
    );
    const token = params.get("token");
    if (token) {
      setToken(token);
      window.history.replaceState(null, "", "/oauth-callback");
      window.location.replace("/");
    } else {
      navigate({ to: "/login" });
    }
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground">
      Completing sign in...
    </div>
  );
}
