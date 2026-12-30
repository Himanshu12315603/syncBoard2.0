import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Loader2, PanelsTopLeft } from "lucide-react";
import { toast } from "sonner";

import { api, API_URL, isApiConfigured, setToken } from "@/lib/api";
import { getErrorMessage } from "@/lib/error-message";
import { LINKEDIN_URL } from "@/lib/site";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — SyncBoard" }] }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        setToken(await api.signin({ email: email.trim(), password }));
        toast.success("Welcome back");
      } else {
        const token = await api.signup({
          email: email.trim(),
          password,
          profile: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(email.trim())}`,
          description: description.trim() || "Team member",
        });
        setToken(token);
        toast.success("Your account is ready");
      }
      navigate({ to: "/" });
    } catch (error) {
      const message = getErrorMessage(error, "Authentication failed");
      setErrorMsg(
        message === "Failed to fetch"
          ? "The server is not responding right now. You can still use the starter board and try again later."
          : message,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <header className="auth-nav">
        <a href="/" className="auth-logo">
          <span className="auth-logo-mark">
            <PanelsTopLeft size={19} />
          </span>
          SyncBoard
        </a>
        <a href="/" className="auth-back">
          <ArrowLeft size={16} /> Explore without an account
        </a>
      </header>
      <main className="auth-layout">
        <section className="auth-form-panel" aria-labelledby="auth-title">
          <span className="auth-eyebrow">YOUR SPACE TO MAKE PROGRESS</span>
          <h1 id="auth-title">{mode === "signin" ? "Good to have you back." : "Make it yours."}</h1>
          <p className="auth-subtitle">
            {mode === "signin"
              ? "Pick up right where you left off, with your team and tasks in one place."
              : "Create a workspace for the plans and people that matter to you."}
          </p>
          <div className="auth-mode" role="group" aria-label="Account mode">
            <button
              type="button"
              className={mode === "signin" ? "active" : ""}
              onClick={() => {
                setMode("signin");
                setErrorMsg(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
              }}
            >
              Create account
            </button>
          </div>
          {errorMsg && (
            <div className="auth-error" role="alert">
              {errorMsg} <a href="/">Use the starter board</a>
            </div>
          )}
          {!isApiConfigured && (
            <div className="auth-error" role="status">
              Online accounts are temporarily unavailable. The starter board still works.
            </div>
          )}
          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="auth-email">Email address</label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <label htmlFor="auth-password">Password</label>
            <Input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={mode === "signup" ? 8 : 1}
              placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {mode === "signup" && (
              <>
                <label htmlFor="auth-desc">
                  What do you work on? <span>(optional)</span>
                </label>
                <Textarea
                  id="auth-desc"
                  rows={2}
                  placeholder="A few words about you"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </>
            )}
            <button type="submit" className="auth-submit" disabled={loading || !isApiConfigured}>
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <>
                  {mode === "signin" ? "Sign in to workspace" : "Create my account"}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          <div className="auth-divider">
            <span>or</span>
          </div>
          {isApiConfigured ? (
            <a className="auth-google" href={`${API_URL}/api/v1/auth/google`}>
              <span className="auth-google-g">G</span> Continue with Google
            </a>
          ) : (
            <span className="auth-google is-disabled">Google sign-in unavailable</span>
          )}
          <p className="auth-guest-note">
            Just exploring?{" "}
            <a href="/">
              Open the free starter board <ArrowRight size={14} />
            </a>
          </p>
        </section>
        <aside
          className="auth-story"
          aria-label="Workspace preview"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty(
              "--auth-mouse-x",
              `${event.clientX - rect.left}px`,
            );
            event.currentTarget.style.setProperty(
              "--auth-mouse-y",
              `${event.clientY - rect.top}px`,
            );
          }}
        >
          <span className="auth-story-kicker">A BETTER WAY TO KEEP MOVING</span>
          <h2>
            Less juggling.
            <br />
            <em>More getting there.</em>
          </h2>
          <p>From the first idea to the final check, every step has a home.</p>
          <div className="auth-preview-board" aria-hidden="true">
            <div className="auth-preview-top">
              <span className="auth-preview-logo">
                <PanelsTopLeft size={14} /> Project board
              </span>
              <span className="auth-preview-live">
                <span /> Live
              </span>
            </div>
            <div className="auth-preview-columns">
              <div>
                <h3>
                  To do <span>2</span>
                </h3>
                <p>Plan the next release</p>
                <p>Write the first draft</p>
              </div>
              <div>
                <h3>
                  In progress <span>1</span>
                </h3>
                <p>Review the details</p>
              </div>
              <div>
                <h3>
                  Done <span>1</span>
                </h3>
                <p>
                  <Check size={13} /> Share the update
                </p>
              </div>
            </div>
          </div>
          <div className="auth-story-footer">
            <span>01 / ORGANIZE</span>
            <span>02 / COLLABORATE</span>
            <span>03 / FINISH</span>
          </div>
        </aside>
      </main>
      <footer className="auth-footer">
        <span>© SyncBoard · Built for real work.</span>
        <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
          Connect with Himanshu on LinkedIn <ArrowRight size={14} />
        </a>
      </footer>
    </div>
  );
}
