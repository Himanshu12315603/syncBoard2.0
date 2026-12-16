import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PanelsTopLeft, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { api, API_URL, setToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Sign in — SyncBoard" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [description, setDescription] = useState("");
  const [profile, setProfile] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        const token = await api.signin({ email: email.trim(), password });
        setToken(token);
        toast.success("Signed in successfully");
        navigate({ to: "/" });
      } else {
        if (password.length < 8) {
          toast.error("Password must be at least 8 characters");
          setLoading(false);
          return;
        }
        const token = await api.signup({
          email: email.trim(),
          password,
          profile:
            profile.trim() ||
            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(email.trim())}`,
          description: description.trim() || "Team member",
        });
        if (token) {
          setToken(token);
          toast.success("Account created! Welcome to SyncBoard.");
          navigate({ to: "/" });
        } else {
          toast.success("Account created! Please sign in.");
          setMode("signin");
        }
      }
    } catch (err: any) {
      const msg = err?.message?.replace(/_/g, " ") || "Authentication failed";
      setErrorMsg(
        msg === "Failed to fetch"
          ? "Cannot reach backend server (http://localhost:3000). Make sure the backend is running."
          : msg,
      );
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-7 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="brand-mark">
            <PanelsTopLeft />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-foreground">SyncBoard</h1>
            <p className="text-xs text-muted-foreground">
              Real-time collaborative Kanban workspace
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-0 p-1 mb-6 border border-border">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setErrorMsg(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mode === "signin"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMsg(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mode === "signup"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Create Account
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-secondary-foreground" htmlFor="auth-email">
              Email address
            </label>
            <Input
              id="auth-email"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              className="text-xs font-medium text-secondary-foreground"
              htmlFor="auth-password"
            >
              Password
            </label>
            <Input
              id="auth-password"
              type="password"
              required
              minLength={mode === "signup" ? 8 : 1}
              placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {mode === "signup" && (
            <>
              <div className="space-y-1.5">
                <label
                  className="text-xs font-medium text-secondary-foreground"
                  htmlFor="auth-desc"
                >
                  Role / Bio
                </label>
                <Textarea
                  id="auth-desc"
                  rows={2}
                  placeholder="e.g. Full-stack engineer"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  className="text-xs font-medium text-secondary-foreground"
                  htmlFor="auth-profile"
                >
                  Avatar URL (optional)
                </label>
                <Input
                  id="auth-profile"
                  type="url"
                  placeholder="https://..."
                  value={profile}
                  onChange={(e) => setProfile(e.target.value)}
                />
              </div>
            </>
          )}

          <Button type="submit" className="w-full add-task-button" disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>{mode === "signin" ? "Sign In" : "Create Account"}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>

        <div className="mt-5 pt-5 border-t border-border">
          <a
            href={`${API_URL}/api/v1/auth/google`}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-surface-0 px-4 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors"
          >
            Continue with Google
          </a>
        </div>
      </div>
    </div>
  );
}
