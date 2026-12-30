import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { api, setToken } from "@/lib/api";
import { getErrorMessage } from "@/lib/error-message";
import { LINKEDIN_URL } from "@/lib/site";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Columns3,
  LockKeyhole,
  PanelsTopLeft,
  Plus,
  Sparkles,
  Trash2,
  UsersRound,
} from "lucide-react";

type Task = { id: string; title: string; column: number };
const STORAGE_KEY = "syncboard_guest_tasks_v1";
const COLUMNS = ["To do", "In progress", "Done"];
const STARTER_TASKS: Task[] = [
  { id: "welcome", title: "Explore your new board", column: 0 },
  { id: "plan", title: "Add a task for today", column: 0 },
  { id: "move", title: "Move a task as you work", column: 1 },
  { id: "finish", title: "See your progress grow", column: 2 },
];
const PREVIEW_SCENES = [
  {
    label: "Plan the week",
    title: "A good week starts here",
    note: "Put the work in view before it gets loud.",
    tasks: ["Choose this week’s priorities", "Outline the next release", "Share the plan"],
  },
  {
    label: "Keep moving",
    title: "See the work move",
    note: "One small move makes progress visible.",
    tasks: ["Collect the loose ideas", "Review the first draft", "Send the update"],
  },
  {
    label: "Work together",
    title: "Everyone sees the same picture",
    note: "A shared board keeps the team in step.",
    tasks: ["Agree on the next step", "Bring in a teammate", "Celebrate the finish"],
  },
] as const;

export function GuestWorkspace() {
  const [tasks, setTasks] = useState<Task[]>(STARTER_TASKS);
  const [ready, setReady] = useState(false);
  const [title, setTitle] = useState("");
  const [previewIndex, setPreviewIndex] = useState(0);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  const openFullWorkspace = async () => {
    setOpening(true);
    setOpenError(null);
    try {
      setToken(await api.createGuest());
      window.location.assign("/");
    } catch (error) {
      const message = getErrorMessage(error, "Could not open the workspace. Try again later.");
      setOpenError(
        message === "Failed to fetch"
          ? "The full workspace is temporarily unavailable. You can keep using this starter board."
          : message,
      );
      setOpening(false);
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (
          Array.isArray(parsed) &&
          parsed.every(
            (task) =>
              typeof task?.id === "string" &&
              typeof task?.title === "string" &&
              Number.isInteger(task?.column) &&
              task.column >= 0 &&
              task.column < COLUMNS.length,
          )
        ) {
          setTasks(parsed);
        }
      }
    } catch {
      /* A private browser or stale value should not block the board. */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      } catch {
        /* Storage is optional. */
      }
    }
  }, [ready, tasks]);

  const counts = useMemo(
    () => COLUMNS.map((_, column) => tasks.filter((task) => task.column === column).length),
    [tasks],
  );
  const currentPreview = PREVIEW_SCENES[previewIndex] ?? PREVIEW_SCENES[0]!;

  const addTask = (event: FormEvent) => {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) return;
    setTasks((current) => [...current, { id: crypto.randomUUID(), title: nextTitle, column: 0 }]);
    setTitle("");
  };

  const moveTask = (id: string, column: number) =>
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, column } : task)));
  const deleteTask = (id: string) =>
    setTasks((current) => current.filter((task) => task.id !== id));

  return (
    <div className="guest-page">
      <header className="guest-nav">
        <a className="guest-brand" href="#top" aria-label="SyncBoard home">
          <span className="guest-brand-icon">
            <PanelsTopLeft size={19} />
          </span>
          <span>SyncBoard</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#features">Why SyncBoard</a>
          <a href="#how-it-works">How it works</a>
          <a href="#guest-board">Try the board</a>
        </nav>
        <Link to="/login" className="guest-nav-login">
          Sign in <ArrowRight size={15} />
        </Link>
      </header>

      <main id="top">
        <section className="guest-hero" aria-labelledby="guest-title">
          <div className="guest-hero-copy">
            <span className="guest-eyebrow">
              <Sparkles size={14} /> YOUR DAY, IN ONE PLACE
            </span>
            <h1 id="guest-title">
              Make room for <em>what matters.</em>
            </h1>
            <p>
              Turn ideas into simple tasks, see what is moving, and finish the day with a clear
              picture. Start using SyncBoard right here, with no account required.
            </p>
            <div className="guest-actions">
              <a className="guest-primary" href="#guest-board">
                Try your board <ArrowRight size={17} />
              </a>
              <a className="guest-secondary" href="#how-it-works">
                See how it works <ChevronRight size={16} />
              </a>
            </div>
            <div className="guest-reassurance">
              <Check size={15} /> Free to explore <span /> No sign in needed <span /> Saved on this
              device
            </div>
          </div>
          <div
            className="guest-hero-art"
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              event.currentTarget.style.setProperty(
                "--guest-mouse-x",
                `${event.clientX - rect.left}px`,
              );
              event.currentTarget.style.setProperty(
                "--guest-mouse-y",
                `${event.clientY - rect.top}px`,
              );
            }}
          >
            <div className="guest-preview-window">
              <div className="guest-preview-chrome">
                <span />
                <span />
                <span />
                <strong>SyncBoard / Everyday work</strong>
              </div>
              <div className="guest-preview-workspace">
                <div className="guest-preview-rail">
                  <PanelsTopLeft size={18} />
                  <span>⌂</span>
                  <span>▤</span>
                  <span>◷</span>
                </div>
                <div className="guest-preview-main">
                  <div className="guest-preview-heading">
                    <div>
                      <small>YOUR BOARD</small>
                      <h3>{currentPreview.title}</h3>
                      <p>{currentPreview.note}</p>
                    </div>
                    <span>Today</span>
                  </div>
                  <div className="guest-preview-columns">
                    {(["To do", "In progress", "Done"] as const).map((stage, index) => (
                      <div className="guest-preview-column" key={stage}>
                        <div className="guest-preview-column-head">
                          <span className={`guest-preview-status guest-preview-status-${index}`} />
                          {stage}
                          <small>1</small>
                        </div>
                        <div className="guest-preview-task">
                          <strong>{currentPreview.tasks[index] ?? ""}</strong>
                          <span>
                            {index === 2
                              ? "Completed"
                              : index === 1
                                ? "Moving along"
                                : "Ready when you are"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div
              className="guest-preview-tabs"
              role="group"
              aria-label="Preview SyncBoard features"
            >
              {PREVIEW_SCENES.map((scene, index) => (
                <button
                  type="button"
                  aria-pressed={previewIndex === index}
                  className={previewIndex === index ? "active" : ""}
                  key={scene.label}
                  onClick={() => setPreviewIndex(index)}
                >
                  {scene.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="guest-feature-band" aria-labelledby="features-title">
          <div className="guest-feature-copy">
            <span>MADE FOR THE MIDDLE OF A BUSY DAY</span>
            <h2 id="features-title">A little clarity changes everything.</h2>
            <p>
              Keep the next step easy to find. Move tasks as plans change. Bring your team into the
              same view when the work grows.
            </p>
            <a href="#guest-board">
              Try it for yourself <ArrowRight size={17} />
            </a>
          </div>
          <div className="guest-feature-cards">
            <div>
              <span>01 / FOCUS</span>
              <strong>Know what’s next.</strong>
              <p>Ideas become tasks you can act on.</p>
            </div>
            <div>
              <span>02 / FLOW</span>
              <strong>Make progress visible.</strong>
              <p>Move work across a board as it happens.</p>
            </div>
            <div>
              <span>03 / TOGETHER</span>
              <strong>Stay in step.</strong>
              <p>Shared boards update when your team does.</p>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="guest-how" aria-labelledby="how-title">
          <div className="guest-section-heading">
            <span>THE SIMPLE WAY TO GET GOING</span>
            <h2 id="how-title">
              From “I should” to <em>“it’s done.”</em>
            </h2>
            <p>
              Try a private board here, then open the full workspace without signing in. An account
              is optional when you want a lasting identity.
            </p>
          </div>
          <div className="guest-steps">
            <article>
              <span className="guest-step-number">01</span>
              <div className="guest-step-icon">
                <Plus size={20} />
              </div>
              <h3>Capture it</h3>
              <p>Add a task the moment it comes to mind. Keep your next steps visible.</p>
            </article>
            <article>
              <span className="guest-step-number">02</span>
              <div className="guest-step-icon">
                <Columns3 size={20} />
              </div>
              <h3>Move it forward</h3>
              <p>Shift tasks from To do to In progress, then Done as life happens.</p>
            </article>
            <article>
              <span className="guest-step-number">03</span>
              <div className="guest-step-icon">
                <UsersRound size={20} />
              </div>
              <h3>Grow together</h3>
              <p>Open the full workspace to create boards, invite people, and collaborate live.</p>
            </article>
          </div>
        </section>

        <section id="guest-board" className="guest-board-section" aria-labelledby="board-title">
          <div className="guest-board-heading">
            <div>
              <span className="guest-eyebrow">
                <CircleHelp size={14} /> YOUR INTERACTIVE STARTER BOARD
              </span>
              <h2 id="board-title">Give it a try.</h2>
              <p>Add a task and move it across the board. Your changes stay in this browser.</p>
            </div>
            <span className="guest-board-count">
              {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
            </span>
          </div>
          <form className="guest-task-form" onSubmit={addTask}>
            <label htmlFor="guest-task-title" className="sr-only">
              New task title
            </label>
            <Plus size={19} />
            <input
              id="guest-task-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="What would you like to get done?"
              maxLength={120}
            />
            <button type="submit" disabled={!title.trim()}>
              Add task <ArrowRight size={16} />
            </button>
          </form>
          <div className="guest-board-grid">
            {COLUMNS.map((column, index) => (
              <div className="guest-column" key={column}>
                <div className="guest-column-head">
                  <span className={`guest-column-dot guest-column-dot-${index}`} />
                  <h3>{column}</h3>
                  <span className="guest-column-count">{counts[index]}</span>
                </div>
                <div className="guest-column-list">
                  {tasks
                    .filter((task) => task.column === index)
                    .map((task) => (
                      <article className="guest-task" key={task.id}>
                        <p>{task.title}</p>
                        <div className="guest-task-actions">
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => moveTask(task.id, index - 1)}
                              aria-label={`Move ${task.title} to ${COLUMNS[index - 1]}`}
                            >
                              ←
                            </button>
                          )}
                          {index < COLUMNS.length - 1 && (
                            <button
                              type="button"
                              onClick={() => moveTask(task.id, index + 1)}
                              aria-label={`Move ${task.title} to ${COLUMNS[index + 1]}`}
                            >
                              Move forward <ArrowRight size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteTask(task.id)}
                            aria-label={`Delete ${task.title}`}
                            title="Delete task"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </article>
                    ))}
                  {counts[index] === 0 && (
                    <p className="guest-column-empty">Tasks will show up here.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="guest-storage-note">
            <LockKeyhole size={14} /> This starter board is private to this device. Its tasks are
            separate from the full workspace.
          </p>
        </section>
        <section className="guest-final">
          <div>
            <span>READY FOR MORE?</span>
            <h2>Bring your people and plans together.</h2>
            <p>Create workspaces, organize boards, invite teammates, and see changes live.</p>
          </div>
          <div className="guest-final-actions">
            <button
              type="button"
              className="guest-primary"
              onClick={openFullWorkspace}
              disabled={opening}
            >
              {opening ? "Opening workspace..." : "Open full workspace"} <ArrowRight size={17} />
            </button>
            <Link to="/login" className="guest-secondary">
              Or create an account <ChevronRight size={16} />
            </Link>
            {openError && <p role="alert">{openError}</p>}
          </div>
        </section>
      </main>
      <footer className="guest-footer">
        <span>© SyncBoard</span>
        <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
          Made by Himanshu · Connect on LinkedIn <ArrowRight size={14} />
        </a>
      </footer>
    </div>
  );
}
