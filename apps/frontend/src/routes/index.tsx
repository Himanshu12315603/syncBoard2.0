import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Columns3,
  FolderPlus,
  Layers,
  Lightbulb,
  Loader2,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  PanelsTopLeft,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  UserPlus,
  UsersRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

import { api, ApiError, clearToken, getToken, type IssueItem, type SectionItem } from "@/lib/api";
import { useBoardWebSocket } from "@/hooks/use-board-ws";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IssueDetailDialog } from "@/components/workspace/IssueDetailDialog";
import { MembersDialog } from "@/components/workspace/MembersDialog";
import { CreateOrgDialog, JoinOrgDialog, ProfileDialog } from "@/components/workspace/OrgDialogs";
import { AIAssistantButton } from "@/components/workspace/AIAssistantButton";
import { SmartTaskSuggestions } from "@/components/workspace/SmartTaskSuggestions";
import { Confetti } from "@/components/workspace/Confetti";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SyncBoard — Collaborative Workspace" },
      {
        name: "description",
        content: "Plan, track, and move team tasks in real time.",
      },
    ],
  }),
  component: WorkspacePage,
});

const BOARD_TONES = ["lime", "cyan", "amber"] as const;

function WorkspacePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draggedIssueId, setDraggedIssueId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);

  // Dialog states
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [joinOrgOpen, setJoinOrgOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [createBoardOpen, setCreateBoardOpen] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState("");
  const [creatingBoard, setCreatingBoard] = useState(false);

  const [renameBoardOpen, setRenameBoardOpen] = useState(false);
  const [renameBoardTitle, setRenameBoardTitle] = useState("");

  const [createSectionOpen, setCreateSectionOpen] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");

  const [renamingSection, setRenamingSection] = useState<SectionItem | null>(null);
  const [renameSectionTitle, setRenameSectionTitle] = useState("");

  const [createIssueOpen, setCreateIssueOpen] = useState(false);
  const [newIssueTitle, setNewIssueTitle] = useState("");
  const [newIssueDesc, setNewIssueDesc] = useState("");
  const [newIssueSectionId, setNewIssueSectionId] = useState("");
  const [creatingIssue, setCreatingIssue] = useState(false);

  const [selectedIssue, setSelectedIssue] = useState<IssueItem | null>(null);

  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [confettiTrigger, setConfettiTrigger] = useState(false);

  // Check token on client mount
  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate({ to: "/login" });
      setHasToken(false);
    } else {
      setHasToken(true);
    }
  }, [navigate]);

  // Keyboard shortcut '/' for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName || "")
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const {
    data: me,
    isLoading: meLoading,
    error: meError,
  } = useQuery({
    queryKey: ["me"],
    queryFn: api.getMe,
    enabled: hasToken === true,
    retry: false,
  });

  useEffect(() => {
    if (meError instanceof ApiError && meError.status === 401) {
      clearToken();
      navigate({ to: "/login" });
    }
  }, [meError, navigate]);

  const { data: orgsData, isLoading: orgsLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: api.getOrganizations,
    enabled: !!me,
  });

  const memberships = orgsData?.membership ?? [];

  // Auto-select first org if none selected
  useEffect(() => {
    if (memberships.length > 0) {
      if (!activeOrgId || !memberships.some((m) => m.orgId === activeOrgId)) {
        const firstOrg = memberships[0];
        if (firstOrg) {
          setActiveOrgId(firstOrg.orgId);
        }
      }
    } else {
      setActiveOrgId(null);
    }
  }, [memberships, activeOrgId]);

  const activeMembership = memberships.find((m) => m.orgId === activeOrgId) ?? null;
  const isAdmin = activeMembership?.role === "admin";

  const { data: boardsData, isLoading: boardsLoading } = useQuery({
    queryKey: ["boards", activeOrgId],
    queryFn: () => api.getBoards(activeOrgId!),
    enabled: !!activeOrgId,
  });

  const boards = boardsData?.board ?? [];

  // Auto-select first board when org changes
  useEffect(() => {
    if (boards.length > 0) {
      if (!activeBoardId || !boards.some((b) => b.id === activeBoardId)) {
        const firstBoard = boards[0];
        if (firstBoard) {
          setActiveBoardId(firstBoard.id);
        }
      }
    } else {
      setActiveBoardId(null);
    }
  }, [boards, activeBoardId]);

  const {
    data: boardDetail,
    isLoading: boardDetailLoading,
    refetch: refetchBoard,
  } = useQuery({
    queryKey: ["board", activeBoardId],
    queryFn: () => api.getBoardDetail(activeBoardId!),
    enabled: !!activeBoardId,
  });

  const handleWsIssueMoved = useCallback(() => {
    if (activeBoardId) {
      queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    }
  }, [activeBoardId, queryClient]);

  const handleWsBoardChanged = useCallback(() => {
    if (activeBoardId) {
      queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    }
  }, [activeBoardId, queryClient]);

  const { isConnected, onlineUsers, sendIssueMoved, sendBoardChanged } = useBoardWebSocket({
    boardId: activeBoardId,
    onIssueMoved: handleWsIssueMoved,
    onBoardChanged: handleWsBoardChanged,
  });

  const sections = boardDetail?.section ?? [];

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sections;
    return sections.map((sec) => ({
      ...sec,
      issue: sec.issue.filter(
        (iss) => iss.title.toLowerCase().includes(q) || iss.description.toLowerCase().includes(q),
      ),
    }));
  }, [sections, search]);

  const totalIssues = useMemo(
    () => sections.reduce((acc, s) => acc + s.issue.length, 0),
    [sections],
  );

  const stats = useMemo(() => {
    const todoCount = sections.find((s) => s.title.toLowerCase().includes("to do"))?.issue.length ?? 0;
    const inProgressCount = sections.find((s) => s.title.toLowerCase().includes("progress"))?.issue.length ?? 0;
    const doneCount = sections.find((s) => s.title.toLowerCase().includes("done"))?.issue.length ?? 0;
    const completionRate = totalIssues > 0 ? Math.round((doneCount / totalIssues) * 100) : 0;
    return { todoCount, inProgressCount, doneCount, completionRate };
  }, [sections, totalIssues]);

  // Handlers
  const handleSignOut = () => {
    clearToken();
    queryClient.clear();
    navigate({ to: "/login" });
  };

  const handleCreateBoard = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeOrgId || !newBoardTitle.trim()) return;
    setCreatingBoard(true);
    try {
      const board = await api.createBoard({
        title: newBoardTitle.trim(),
        orgId: activeOrgId,
      });
      // Create default Kanban columns
      await Promise.all([
        api.createSection({ title: "To Do", boardId: board.id }),
        api.createSection({ title: "In Progress", boardId: board.id }),
        api.createSection({ title: "In Review", boardId: board.id }),
        api.createSection({ title: "Done", boardId: board.id }),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["boards", activeOrgId] });
      setActiveBoardId(board.id);
      setNewBoardTitle("");
      setCreateBoardOpen(false);
      toast.success(`Board "${board.title}" created`);
    } catch (err: any) {
      toast.error(err?.message?.replace(/_/g, " ") || "Failed to create board");
    } finally {
      setCreatingBoard(false);
    }
  };

  const handleRenameBoard = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBoardId || !renameBoardTitle.trim()) return;
    try {
      await api.updateBoard(activeBoardId, { title: renameBoardTitle.trim() });
      await queryClient.invalidateQueries({ queryKey: ["boards", activeOrgId] });
      await refetchBoard();
      sendBoardChanged();
      setRenameBoardOpen(false);
      toast.success("Board renamed");
    } catch (err: any) {
      toast.error(err?.message || "Failed to rename board");
    }
  };

  const handleDeleteBoard = async () => {
    if (!activeBoardId) return;
    try {
      await api.deleteBoard(activeBoardId);
      await queryClient.invalidateQueries({ queryKey: ["boards", activeOrgId] });
      setActiveBoardId(null);
      toast.success("Board deleted");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete board");
    }
  };

  const handleCreateSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBoardId || !newSectionTitle.trim()) return;
    try {
      await api.createSection({
        title: newSectionTitle.trim(),
        boardId: activeBoardId,
      });
      setNewSectionTitle("");
      setCreateSectionOpen(false);
      await refetchBoard();
      sendBoardChanged();
      toast.success("Column added");
    } catch (err: any) {
      toast.error(err?.message || "Failed to add column");
    }
  };

  const handleRenameSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!renamingSection || !renameSectionTitle.trim()) return;
    try {
      await api.updateSection(renamingSection.id, {
        title: renameSectionTitle.trim(),
      });
      setRenamingSection(null);
      await refetchBoard();
      sendBoardChanged();
      toast.success("Column renamed");
    } catch (err: any) {
      toast.error(err?.message || "Failed to rename column");
    }
  };

  const handleDeleteSection = async (sectionId: string) => {
    try {
      await api.deleteSection(sectionId);
      await refetchBoard();
      sendBoardChanged();
      toast.success("Column deleted");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete column");
    }
  };

  const openCreateIssueDialog = (sectionId?: string) => {
    const targetId = sectionId || sections[0]?.id || "";
    setNewIssueSectionId(targetId);
    setNewIssueTitle("");
    setNewIssueDesc("");
    setCreateIssueOpen(true);
  };

  const handleAddSuggestion = (title: string) => {
    setNewIssueTitle(title);
    setNewIssueDesc("");
    setNewIssueSectionId(sections[0]?.id || "");
    setSuggestionsOpen(false);
    setCreateIssueOpen(true);
  };

  const handleCreateIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (!newIssueSectionId || !newIssueTitle.trim()) return;
    setCreatingIssue(true);
    try {
      await api.createIssue(newIssueSectionId, {
        title: newIssueTitle.trim(),
        description: newIssueDesc.trim(),
      });
      setCreateIssueOpen(false);
      await refetchBoard();
      sendBoardChanged();
      toast.success("Task added");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create task");
    } finally {
      setCreatingIssue(false);
    }
  };

  const handleMoveIssue = async (issueId: string, targetSectionId: string) => {
    try {
      await api.moveIssue(issueId, targetSectionId);
      await refetchBoard();
      sendIssueMoved(issueId, targetSectionId);

      // Trigger confetti if moved to Done column
      const targetSection = sections.find((s) => s.id === targetSectionId);
      if (targetSection?.title.toLowerCase().includes("done")) {
        setConfettiTrigger(true);
        setTimeout(() => setConfettiTrigger(false), 100);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to move task");
    }
  };

  if (hasToken === null || meLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading workspace...</span>
      </div>
    );
  }

  if (!me) return null;

  const userInitials = me.email.slice(0, 2).toUpperCase();

  return (
    <div className="workspace-shell">
      {/* Sidebar */}
      <aside className="workspace-sidebar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <PanelsTopLeft />
          </div>
          <span className="brand-name">SyncBoard</span>
          <span className="brand-edition">LIVE</span>
        </div>

        {/* Organization Switcher */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="workspace-switcher w-full text-left hover:border-primary/40 transition-colors cursor-pointer"
            >
              <span className="workspace-avatar">
                {activeMembership
                  ? activeMembership.organization.name.slice(0, 1).toUpperCase()
                  : "?"}
              </span>
              <span className="workspace-switcher-copy">
                <strong>
                  {activeMembership ? activeMembership.organization.name : "No workspace"}
                </strong>
                <small>{activeMembership ? `${activeMembership.role}` : "Create or join"}</small>
              </span>
              <ChevronDown className="workspace-switcher-chevron" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {memberships.map((m) => (
              <DropdownMenuItem
                key={m.orgId}
                onClick={() => {
                  setActiveOrgId(m.orgId);
                  setActiveBoardId(null);
                }}
              >
                <Building2 className="mr-2 h-4 w-4" />
                <span className="flex-1 truncate">{m.organization.name}</span>
                {m.orgId === activeOrgId && <Check className="h-3.5 w-3.5 text-primary" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setCreateOrgOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              <span>Create workspace</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setJoinOrgOpen(true)}>
              <UserPlus className="mr-2 h-4 w-4" />
              <span>Join with invite</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Boards List */}
        <div className="sidebar-projects flex-1 overflow-y-auto mt-2">
          <div className="sidebar-section-heading justify-between">
            <p className="sidebar-label">BOARDS</p>
            <div className="flex items-center gap-1">
              <span className="board-total">{boards.length}</span>
              {isAdmin && activeOrgId && (
                <button
                  type="button"
                  onClick={() => setCreateBoardOpen(true)}
                  className="p-0.5 rounded hover:bg-sidebar-accent text-muted-foreground hover:text-foreground"
                  title="New board"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {boardsLoading ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Loading boards...</p>
          ) : boards.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              {activeOrgId ? "No boards yet." : "Select a workspace first."}
            </p>
          ) : (
            boards.map((board, idx) => {
              const tone = BOARD_TONES[idx % BOARD_TONES.length];
              return (
                <Button
                  key={board.id}
                  variant="ghost"
                  className={`sidebar-link board-link ${activeBoardId === board.id ? "is-active" : ""}`}
                  onClick={() => setActiveBoardId(board.id)}
                >
                  <span className={`board-dot board-dot--${tone}`} aria-hidden="true" />
                  <span className="board-link-name">{board.title}</span>
                </Button>
              );
            })
          )}
        </div>

        {/* Bottom Profile & Actions */}
        <div className="sidebar-bottom pt-3">
          {activeOrgId && (
            <Button
              variant="ghost"
              className="sidebar-link mb-2"
              onClick={() => setMembersOpen(true)}
            >
              <UsersRound className="h-4 w-4" />
              <span>Team & Invites</span>
            </Button>
          )}
          <div className="profile-row">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left hover:opacity-80 cursor-pointer"
            >
              <span className="avatar avatar--mj">{userInitials}</span>
              <span className="profile-copy">
                <strong>{me.email}</strong>
                <small>{me.description || "Team member"}</small>
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
              onClick={handleSignOut}
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="workspace-main flex flex-col">
        <header className="workspace-topbar">
          <div className="breadcrumb-line">
            <span>{activeMembership?.organization.name || "SyncBoard"}</span>
            {boardDetail && (
              <>
                <span className="breadcrumb-slash">/</span>
                <strong>{boardDetail.title}</strong>
              </>
            )}
          </div>

          <div className="topbar-tools">
            <label className="search-field">
              <Search aria-hidden="true" />
              <Input
                ref={searchInputRef}
                aria-label="Search tasks"
                className="search-input"
                placeholder="Search tasks"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <kbd>/</kbd>
            </label>

            {activeBoardId && (
              <>
                <div className="topbar-divider" />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSuggestionsOpen(true)}
                  className="gap-1.5 text-xs"
                  title="Get AI task suggestions"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>AI Suggestions</span>
                </Button>
                <div className="topbar-divider" />
                <div
                  className="flex items-center gap-2"
                  title={isConnected ? "WebSocket connected" : "Disconnected"}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] font-semibold border ${
                      isConnected
                        ? "border-primary/30 text-primary bg-primary/10"
                        : "border-border text-muted-foreground bg-surface-0"
                    }`}
                  >
                    {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    {isConnected ? "Live" : "Offline"}
                  </span>
                  {onlineUsers.length > 0 && (
                    <div
                      className="team-stack"
                      title={`${onlineUsers.length} other collaborator(s) online`}
                    >
                      {onlineUsers.slice(0, 4).map((u) => (
                        <span key={u.id} className="avatar avatar--ak" title={u.email || u.id}>
                          {(u.email || "U").slice(0, 2).toUpperCase()}
                        </span>
                      ))}
                      {onlineUsers.length > 4 && (
                        <span className="team-add">+{onlineUsers.length - 4}</span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        <div className="workspace-content flex-1 w-full">
          {/* No organization onboarding */}
          {!orgsLoading && memberships.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center max-w-md mx-auto">
              <div className="relative mb-6">
                <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-cyan-500/20 blur-3xl rounded-full" />
                <div className="relative brand-mark mb-4 w-16 h-16 mx-auto">
                  <Building2 className="w-8 h-8" />
                </div>
              </div>
              <h1 className="font-heading text-3xl font-semibold text-foreground mb-2">
                Welcome to SyncBoard
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Create your first workspace or join an existing team using an invite code.
              </p>
              <div className="mt-8 flex items-center gap-3">
                <Button className="add-task-button" onClick={() => setCreateOrgOpen(true)}>
                  <Plus className="h-4 w-4" />
                  <span>Create workspace</span>
                </Button>
                <Button variant="outline" onClick={() => setJoinOrgOpen(true)}>
                  <UserPlus className="h-4 w-4 mr-1.5" />
                  <span>Join workspace</span>
                </Button>
              </div>
            </div>
          )}

          {/* Organization exists, but no boards */}
          {activeOrgId && !boardsLoading && boards.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center max-w-md mx-auto">
              <div className="relative mb-6">
                <div className="absolute inset-0 bg-gradient-to-r from-amber-500/20 to-orange-500/20 blur-3xl rounded-full" />
                <div className="relative brand-mark mb-4 w-16 h-16 mx-auto">
                  <FolderPlus className="w-8 h-8" />
                </div>
              </div>
              <h2 className="font-heading text-2xl font-semibold text-foreground mb-2">
                No boards in {activeMembership?.organization.name}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {isAdmin
                  ? "Create a board to start organizing tasks with your team."
                  : "Ask a workspace admin to create a board."}
              </p>
              {isAdmin && (
                <Button className="add-task-button mt-8" onClick={() => setCreateBoardOpen(true)}>
                  <Plus className="h-4 w-4" />
                  <span>Create board</span>
                </Button>
              )}
            </div>
          )}

          {/* Active Board View */}
          {activeBoardId && boardDetail && (
            <>
              {/* Stats Section */}
              <section className="stats-section">
                <div className="stat-card stat-card--cyan">
                  <span className="stat-label">To Do</span>
                  <span className="stat-value">{stats.todoCount}</span>
                  <span className="stat-change stat-change--negative">
                    <ArrowDown className="h-3 w-3" />
                    Pending
                  </span>
                  <div className="stat-icon">
                    <FolderPlus className="h-5 w-5" />
                  </div>
                </div>
                <div className="stat-card stat-card--amber">
                  <span className="stat-label">In Progress</span>
                  <span className="stat-value">{stats.inProgressCount}</span>
                  <span className="stat-change">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Active
                  </span>
                  <div className="stat-icon">
                    <Loader2 className="h-5 w-5" />
                  </div>
                </div>
                <div className="stat-card stat-card--lime">
                  <span className="stat-label">Completed</span>
                  <span className="stat-value">{stats.doneCount}</span>
                  <span className="stat-change stat-change--positive">
                    <Check className="h-3 w-3" />
                    {stats.completionRate}% done
                  </span>
                  <div className="stat-icon">
                    <Check className="h-5 w-5" />
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Total Tasks</span>
                  <span className="stat-value">{totalIssues}</span>
                  <span className="stat-change">
                    <Layers className="h-3 w-3" />
                    All tasks
                  </span>
                  <div className="stat-icon">
                    <Layers className="h-5 w-5" />
                  </div>
                </div>
              </section>

              <section className="board-intro">
                <div className="board-title-group">
                  <div className="board-overline">
                    <span className="board-dot board-dot--lime" />
                    {activeMembership?.organization.name.toUpperCase()} · {totalIssues}{" "}
                    {totalIssues === 1 ? "TASK" : "TASKS"}
                  </div>
                  <div className="board-title-line">
                    <h1>{boardDetail.title}</h1>
                    {isAdmin && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground"
                          >
                            <Settings className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem
                            onClick={() => {
                              setRenameBoardTitle(boardDetail.title);
                              setRenameBoardOpen(true);
                            }}
                          >
                            <Pencil className="mr-2 h-3.5 w-3.5" />
                            <span>Rename board</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={handleDeleteBoard}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" />
                            <span>Delete board</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <Button variant="outline" size="sm" onClick={() => setCreateSectionOpen(true)}>
                      <Columns3 className="h-3.5 w-3.5 mr-1.5" />
                      <span>Add column</span>
                    </Button>
                  )}
                  <Button
                    className="add-task-button"
                    onClick={() => openCreateIssueDialog()}
                    disabled={sections.length === 0}
                  >
                    <Plus />
                    <span>Add task</span>
                  </Button>
                </div>
              </section>

              <section className="kanban-scroll mt-6" aria-label={`${boardDetail.title} board`}>
                {boardDetailLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading board...</span>
                  </div>
                ) : sections.length === 0 ? (
                  <div className="empty-column py-16">
                    <span>No columns on this board yet.</span>
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCreateSectionOpen(true)}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add first column
                      </Button>
                    )}
                  </div>
                ) : (
                  <div
                    className="kanban-grid"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(sections.length, 1)}, minmax(260px, 1fr))`,
                    }}
                  >
                    {filteredSections.map((section, colIdx) => (
                      <section
                        key={section.id}
                        className={`kanban-column rounded-lg transition-colors ${
                          dragOverSectionId === section.id
                            ? "ring-1 ring-primary/60 bg-primary/5"
                            : ""
                        }`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverSectionId(section.id);
                        }}
                        onDragLeave={() => setDragOverSectionId(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverSectionId(null);
                          if (draggedIssueId) {
                            handleMoveIssue(draggedIssueId, section.id);
                            setDraggedIssueId(null);
                          }
                        }}
                      >
                        <header className="column-heading">
                          <div className="column-heading-main">
                            <span
                              className={`column-status ${
                                colIdx === 0
                                  ? ""
                                  : colIdx === 1
                                    ? "column-status--progress"
                                    : colIdx === 2
                                      ? "column-status--review"
                                      : "column-status--done"
                              }`}
                            />
                            <h2>{section.title}</h2>
                            <span className="column-count">{section.issue.length}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="column-add"
                              title={`Add task to ${section.title}`}
                              onClick={() => openCreateIssueDialog(section.id)}
                            >
                              <Plus />
                            </Button>
                            {isAdmin && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="column-add">
                                    <MoreHorizontal className="h-3.5 w-3.5" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setRenamingSection(section);
                                      setRenameSectionTitle(section.title);
                                    }}
                                  >
                                    <Pencil className="mr-2 h-3.5 w-3.5" />
                                    <span>Rename column</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => handleDeleteSection(section.id)}
                                  >
                                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                                    <span>Delete column</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </header>

                        <div className="task-stack">
                          {section.issue.map((issue) => {
                            const prevSection = sections[colIdx - 1];
                            const nextSection = sections[colIdx + 1];
                            const commentCount = issue._count?.comments ?? 0;

                            return (
                              <article
                                key={issue.id}
                                draggable
                                onDragStart={() => setDraggedIssueId(issue.id)}
                                onDragEnd={() => {
                                  setDraggedIssueId(null);
                                  setDragOverSectionId(null);
                                }}
                                onClick={() => setSelectedIssue(issue)}
                                className="task-card cursor-pointer"
                              >
                                <h3>{issue.title}</h3>
                                {issue.description && (
                                  <p className="task-description">{issue.description}</p>
                                )}

                                <div className="task-card-footer">
                                  <div className="task-meta">
                                    {commentCount > 0 && (
                                      <span
                                        className="task-stat"
                                        title={`${commentCount} comments`}
                                      >
                                        <MessageCircle /> {commentCount}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className="ml-auto flex items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {prevSection && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="task-move-button"
                                        title={`Move to ${prevSection.title}`}
                                        onClick={() => handleMoveIssue(issue.id, prevSection.id)}
                                      >
                                        <ArrowLeft />
                                      </Button>
                                    )}
                                    {nextSection && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="task-move-button"
                                        title={`Move to ${nextSection.title}`}
                                        onClick={() => handleMoveIssue(issue.id, nextSection.id)}
                                      >
                                        <ArrowRight />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}

                          {section.issue.length === 0 && (
                            <div className="empty-column">
                              <span className="text-muted-foreground/60">No tasks here</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openCreateIssueDialog(section.id)}
                                className="text-foreground hover:text-primary transition-colors"
                              >
                                <Plus className="h-3.5 w-3.5" /> Add one
                              </Button>
                            </div>
                          )}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      {/* Create Board Dialog */}
      <Dialog open={createBoardOpen} onOpenChange={setCreateBoardOpen}>
        <DialogContent className="max-w-md border-border bg-surface-1">
          <DialogHeader>
            <DialogTitle className="font-heading text-foreground">Create board</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Creates a new board with To Do, In Progress, In Review, and Done columns.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateBoard} className="space-y-3 mt-1">
            <Input
              autoFocus
              required
              placeholder="Board title (e.g. Sprint 05)"
              value={newBoardTitle}
              onChange={(e) => setNewBoardTitle(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreateBoardOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="add-task-button" disabled={creatingBoard}>
                {creatingBoard && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Create board</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Board Dialog */}
      <Dialog open={renameBoardOpen} onOpenChange={setRenameBoardOpen}>
        <DialogContent className="max-w-md border-border bg-surface-1">
          <DialogHeader>
            <DialogTitle className="font-heading text-foreground">Rename board</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRenameBoard} className="space-y-3 mt-1">
            <Input
              autoFocus
              required
              value={renameBoardTitle}
              onChange={(e) => setRenameBoardTitle(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRenameBoardOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="add-task-button">
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Section Dialog */}
      <Dialog open={createSectionOpen} onOpenChange={setCreateSectionOpen}>
        <DialogContent className="max-w-md border-border bg-surface-1">
          <DialogHeader>
            <DialogTitle className="font-heading text-foreground">Add column</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateSection} className="space-y-3 mt-1">
            <Input
              autoFocus
              required
              placeholder="Column name (e.g. QA Testing)"
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreateSectionOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="add-task-button">
                Add column
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Section Dialog */}
      <Dialog open={!!renamingSection} onOpenChange={(o) => !o && setRenamingSection(null)}>
        <DialogContent className="max-w-md border-border bg-surface-1">
          <DialogHeader>
            <DialogTitle className="font-heading text-foreground">Rename column</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRenameSection} className="space-y-3 mt-1">
            <Input
              autoFocus
              required
              value={renameSectionTitle}
              onChange={(e) => setRenameSectionTitle(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRenamingSection(null)}>
                Cancel
              </Button>
              <Button type="submit" className="add-task-button">
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Issue Dialog */}
      <Dialog open={createIssueOpen} onOpenChange={setCreateIssueOpen}>
        <DialogContent className="new-task-dialog">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>Add a task to {boardDetail?.title}.</DialogDescription>
          </DialogHeader>
          <form className="task-form" onSubmit={handleCreateIssue}>
            <label className="form-label" htmlFor="task-title">
              Task title
            </label>
            <Input
              id="task-title"
              autoFocus
              required
              placeholder="What needs to be done?"
              value={newIssueTitle}
              onChange={(e) => setNewIssueTitle(e.target.value)}
            />
            <div className="flex items-center justify-between">
              <label className="form-label" htmlFor="task-desc">
                Description
              </label>
              <AIAssistantButton
                title={newIssueTitle}
                onDescriptionGenerated={setNewIssueDesc}
                disabled={!newIssueTitle.trim()}
              />
            </div>
            <Textarea
              id="task-desc"
              rows={3}
              placeholder="Add details or acceptance criteria..."
              value={newIssueDesc}
              onChange={(e) => setNewIssueDesc(e.target.value)}
            />
            <label className="form-label">Column</label>
            <Select value={newIssueSectionId} onValueChange={setNewIssueSectionId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sections.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="dialog-actions">
              <Button type="button" variant="ghost" onClick={() => setCreateIssueOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="add-task-button" disabled={creatingIssue}>
                {creatingIssue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus />}
                <span>Add task</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Issue Detail + Comments Dialog */}
      {activeBoardId && (
        <IssueDetailDialog
          issue={selectedIssue}
          sections={sections}
          currentUserId={me.id}
          boardId={activeBoardId}
          onClose={() => setSelectedIssue(null)}
          onIssueMoved={sendIssueMoved}
          onBoardChanged={sendBoardChanged}
        />
      )}

      {/* Org Dialogs */}
      <CreateOrgDialog
        open={createOrgOpen}
        onOpenChange={setCreateOrgOpen}
        onCreated={(orgId) => {
          setActiveOrgId(orgId);
          setActiveBoardId(null);
        }}
      />
      <JoinOrgDialog open={joinOrgOpen} onOpenChange={setJoinOrgOpen} onJoined={() => {}} />
      {activeMembership && (
        <MembersDialog
          open={membersOpen}
          onOpenChange={setMembersOpen}
          orgId={activeMembership.orgId}
          orgName={activeMembership.organization.name}
          isAdmin={isAdmin}
          currentUserId={me.id}
        />
      )}
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} user={me} />

      {/* AI Task Suggestions */}
      {activeBoardId && boardDetail && (
        <SmartTaskSuggestions
          open={suggestionsOpen}
          onClose={() => setSuggestionsOpen(false)}
          currentTasks={sections.flatMap((s) => s.issue)}
          boardTitle={boardDetail.title}
          onAddSuggestion={handleAddSuggestion}
        />
      )}

      {/* Confetti Animation */}
      <Confetti trigger={confettiTrigger} />
    </div>
  );
}
