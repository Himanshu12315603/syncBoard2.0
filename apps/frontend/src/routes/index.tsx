import { getErrorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Columns3,
  FolderPlus,
  Lightbulb,
  Loader2,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  PanelsTopLeft,
  Pencil,
  Plus,
  RefreshCw,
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
import { useBoardWebSocket, type OnlineUser } from "@/hooks/use-board-ws";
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
import { GuestWorkspace } from "@/components/workspace/GuestWorkspace";
import { PersonAvatar } from "@/components/workspace/PersonAvatar";
import { LINKEDIN_URL } from "@/lib/site";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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

function personName(email?: string) {
  if (!email) return "Teammate";
  if (email.startsWith("guest-") && email.endsWith("@syncboard.invalid")) return "Guest";
  const name =
    email
      .split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .trim() || "Teammate";
  return name.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function presenceActivity(user: OnlineUser) {
  if (user.activity?.type === "viewing_issue") return `Viewing ${user.activity.issueTitle}`;
  if (user.activity?.type === "creating_issue") return "Creating a task";
  return `On ${user.boardTitle || "this board"}`;
}

function WorkspacePage() {
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [taskFilter, setTaskFilter] = useState<"all" | "active" | "done">("all");
  const [sortMode, setSortMode] = useState<"board" | "az">("board");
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
  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const [quickAdding, setQuickAdding] = useState(false);
  const isWritingQuickTask = quickTaskTitle.trim().length > 0;

  const [selectedIssue, setSelectedIssue] = useState<IssueItem | null>(null);

  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [confettiTrigger, setConfettiTrigger] = useState(false);

  // A visitor can use a local board immediately; an account enables collaboration.
  useEffect(() => {
    setHasToken(!!getToken());
  }, []);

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
      queryClient.clear();
      setHasToken(false);
    }
  }, [meError, queryClient]);

  const { data: orgsData, isLoading: orgsLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: api.getOrganizations,
    enabled: !!me,
  });

  const memberships = useMemo(() => orgsData?.membership ?? [], [orgsData]);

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

  const boards = useMemo(() => boardsData?.board ?? [], [boardsData]);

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

  const {
    isConnected,
    connectionStatus,
    connectionMessage,
    retryConnection,
    onlineUsers,
    sendIssueMoved,
    sendBoardChanged,
    sendActivity,
  } = useBoardWebSocket({
    boardId: activeBoardId,
    onIssueMoved: handleWsIssueMoved,
    onBoardChanged: handleWsBoardChanged,
  });

  useEffect(() => {
    if (!activeBoardId || isConnected) return;
    const timer = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    }, 15000);
    return () => clearInterval(timer);
  }, [activeBoardId, isConnected, queryClient]);

  useEffect(() => {
    if (!activeBoardId || !isConnected) return;
    if (selectedIssue?.boardId === activeBoardId) {
      sendActivity("viewing_issue", selectedIssue.id);
    } else if (createIssueOpen || isWritingQuickTask) {
      sendActivity("creating_issue");
    } else {
      sendActivity("board");
    }
  }, [
    activeBoardId,
    isConnected,
    selectedIssue?.id,
    selectedIssue?.boardId,
    createIssueOpen,
    isWritingQuickTask,
    sendActivity,
  ]);

  const sections = useMemo(() => boardDetail?.section ?? [], [boardDetail]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "n" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !activeBoardId ||
        !sections[0]
      )
        return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes((event.target as HTMLElement)?.tagName || ""))
        return;
      event.preventDefault();
      setNewIssueSectionId(sections[0].id);
      setNewIssueTitle("");
      setNewIssueDesc("");
      setCreateIssueOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeBoardId, sections]);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sections.map((sec) => ({
      ...sec,
      issue: sec.issue
        .filter((iss) => {
          const matchesSearch =
            !q || iss.title.toLowerCase().includes(q) || iss.description.toLowerCase().includes(q);
          const isDone = sec.title.toLowerCase().includes("done");
          return (
            matchesSearch && (taskFilter === "all" || (taskFilter === "done" ? isDone : !isDone))
          );
        })
        .sort((a, b) => (sortMode === "az" ? a.title.localeCompare(b.title) : 0)),
    }));
  }, [sections, search, taskFilter, sortMode]);

  const visibleIssueCount = filteredSections.reduce(
    (count, section) => count + section.issue.length,
    0,
  );

  const totalIssues = useMemo(
    () => sections.reduce((acc, s) => acc + s.issue.length, 0),
    [sections],
  );

  const stats = useMemo(() => {
    const doneCount = sections
      .filter((section) => /done|complete/i.test(section.title))
      .reduce((count, section) => count + section.issue.length, 0);
    const inProgressCount = sections
      .filter(
        (section) =>
          /progress|review|doing/i.test(section.title) && !/done|complete/i.test(section.title),
      )
      .reduce((count, section) => count + section.issue.length, 0);
    const todoCount = totalIssues - inProgressCount - doneCount;
    const completionRate = totalIssues > 0 ? Math.round((doneCount / totalIssues) * 100) : 0;
    return { todoCount, inProgressCount, doneCount, completionRate };
  }, [sections, totalIssues]);

  const quickTaskSection = useMemo(
    () =>
      sections.find((section) => /to do|backlog|planned/i.test(section.title)) ??
      sections.find((section) => !/done|complete/i.test(section.title)) ??
      sections[0],
    [sections],
  );

  const focusTasks = useMemo(() => {
    const active = sections.filter(
      (section) =>
        /progress|review|doing/i.test(section.title) && !/done|complete/i.test(section.title),
    );
    const waiting = sections.filter(
      (section) => !/progress|review|doing|done|complete/i.test(section.title),
    );
    return [...active, ...waiting]
      .flatMap((section) => section.issue.map((issue) => ({ issue, section })))
      .slice(0, 3);
  }, [sections]);

  // Handlers
  const handleSignOut = () => {
    clearToken();
    queryClient.clear();
    setHasToken(false);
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create board"));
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to rename board"));
    }
  };

  const handleDeleteBoard = async () => {
    if (!activeBoardId) return;
    try {
      await api.deleteBoard(activeBoardId);
      await queryClient.invalidateQueries({ queryKey: ["boards", activeOrgId] });
      setActiveBoardId(null);
      toast.success("Board deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete board"));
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to add column"));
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to rename column"));
    }
  };

  const handleDeleteSection = async (sectionId: string) => {
    try {
      await api.deleteSection(sectionId);
      await refetchBoard();
      sendBoardChanged();
      toast.success("Column deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete column"));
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create task"));
    } finally {
      setCreatingIssue(false);
    }
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTaskTitle.trim();
    if (!quickTaskSection || !title || quickAdding) return;
    setQuickAdding(true);
    try {
      await api.createIssue(quickTaskSection.id, { title, description: "" });
      setQuickTaskTitle("");
      await refetchBoard();
      sendBoardChanged();
      toast.success(`Added to ${quickTaskSection.title}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create task"));
    } finally {
      setQuickAdding(false);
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to move task"));
    }
  };

  if (hasToken && meLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Loading workspace...</span>
      </div>
    );
  }

  if (!hasToken) return <GuestWorkspace />;
  if (!me) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p>We could not load your workspace. Check the backend connection and try again.</p>
        <Button onClick={() => queryClient.invalidateQueries({ queryKey: ["me"] })}>
          Try again
        </Button>
        <Button variant="ghost" onClick={handleSignOut}>
          Continue as guest
        </Button>
      </div>
    );
  }

  const isGuest = me.email.startsWith("guest-") && me.email.endsWith("@syncboard.invalid");
  const otherOnlineUsers = onlineUsers.filter((user) => user.id !== me.id);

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

        {activeBoardId && (
          <nav className="sidebar-nav workspace-shortcuts" aria-label="Workspace shortcuts">
            <p className="sidebar-label">WORKSPACE</p>
            <a className="sidebar-link shortcut-link" href="#daily-overview">
              <PanelsTopLeft size={16} /> Overview
            </a>
            <a className="sidebar-link shortcut-link" href="#board-workspace">
              <Columns3 size={16} /> Board
            </a>
          </nav>
        )}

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
              <PersonAvatar identity={me.id} />
              <span className="profile-copy">
                <strong>{isGuest ? "Guest" : me.email}</strong>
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
                <div className="flex items-center gap-2" title={connectionMessage}>
                  <span
                    className={`connection-pill ${isConnected ? "is-live" : connectionStatus === "access-denied" || connectionStatus === "unavailable" ? "has-error" : "is-connecting"}`}
                    role="status"
                    aria-live="polite"
                  >
                    {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    {connectionStatus === "live"
                      ? "Live sync"
                      : connectionStatus === "connecting"
                        ? "Connecting"
                        : connectionStatus === "reconnecting"
                          ? "Reconnecting"
                          : "Sync unavailable"}
                  </span>
                  {!isConnected && connectionStatus !== "connecting" && (
                    <button
                      type="button"
                      className="connection-retry"
                      onClick={retryConnection}
                      title="Retry live connection"
                      aria-label="Retry live connection"
                    >
                      <RefreshCw size={14} />
                    </button>
                  )}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="presence-trigger"
                        aria-label={`Show workspace activity${isConnected ? `, ${otherOnlineUsers.length + 1} online` : ""}`}
                      >
                        <span className="presence-avatars" aria-hidden="true">
                          <PersonAvatar identity={me.id} />
                          {otherOnlineUsers.slice(0, 2).map((user) => (
                            <PersonAvatar identity={user.id} key={user.id} />
                          ))}
                        </span>
                        <span>
                          {isConnected ? `${otherOnlineUsers.length + 1} online` : "People"}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="presence-popover">
                      <div className="presence-heading">
                        <div>
                          <span>WORKSPACE ACTIVITY</span>
                          <strong>People here now</strong>
                        </div>
                        <span className="presence-count">
                          {isConnected ? otherOnlineUsers.length + 1 : "–"}
                        </span>
                      </div>
                      <div className="presence-list">
                        <div className="presence-person">
                          <PersonAvatar identity={me.id} />
                          <div>
                            <strong>
                              {personName(me.email)} <small>(you)</small>
                            </strong>
                            <small>{me.email}</small>
                            <span>
                              {selectedIssue?.boardId === activeBoardId
                                ? `Viewing ${selectedIssue.title}`
                                : createIssueOpen || isWritingQuickTask
                                  ? "Creating a task"
                                  : `On ${boardDetail?.title || "this board"}`}
                            </span>
                          </div>
                          <i className={isConnected ? "presence-dot is-online" : "presence-dot"} />
                        </div>
                        {otherOnlineUsers.map((user) => (
                          <div className="presence-person" key={user.id}>
                            <PersonAvatar identity={user.id} />
                            <div>
                              <strong>{personName(user.email)}</strong>
                              <small>{user.email || "Workspace member"}</small>
                              <span title={presenceActivity(user)}>{presenceActivity(user)}</span>
                            </div>
                            <i className="presence-dot is-online" />
                          </div>
                        ))}
                      </div>
                      {!isConnected && (
                        <p className="presence-note">Live presence is reconnecting.</p>
                      )}
                      {isConnected && otherOnlineUsers.length === 0 && (
                        <p className="presence-note">
                          You are the only person in this workspace right now.
                        </p>
                      )}
                      <p className="presence-privacy">
                        Activity shows the task someone has open, or their current board.
                      </p>
                    </PopoverContent>
                  </Popover>
                </div>
              </>
            )}
          </div>
        </header>

        <div className="workspace-content flex-1 w-full">
          {isGuest && (
            <div className="guest-account-banner">
              <span>
                This is your guest workspace. It stays available in this browser for 90 days.
              </span>
              <a href="/login">
                Create an account for a permanent identity <ArrowRight size={14} />
              </a>
            </div>
          )}
          {activeBoardId && !isConnected && connectionStatus !== "connecting" && (
            <div className="sync-notice" role="status">
              <WifiOff size={16} />
              <span>
                {connectionMessage} The board checks for updates every 15 seconds meanwhile.
              </span>
              <button type="button" onClick={retryConnection}>
                Retry
              </button>
            </div>
          )}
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
              <section className="daily-overview" id="daily-overview" aria-label="Board overview">
                <div className="daily-hero">
                  <div className="daily-hero-copy">
                    <span className="daily-eyebrow">
                      <span /> WORKSPACE OVERVIEW
                    </span>
                    <h1>
                      {stats.inProgressCount > 0
                        ? `${stats.inProgressCount} ${stats.inProgressCount === 1 ? "task" : "tasks"} in motion.`
                        : "Ready when you are."}
                    </h1>
                    <p>
                      {boardDetail.title} <span aria-hidden="true">·</span> {stats.todoCount} ready
                      to start <span aria-hidden="true">·</span> {stats.doneCount} completed
                    </p>
                  </div>
                  <div className="daily-hero-aside" aria-label="Board progress">
                    <div className="daily-progress-heading">
                      <span className="daily-progress-label">BOARD PROGRESS</span>
                      <strong>{stats.completionRate}%</strong>
                    </div>
                    <div
                      className="daily-progress-track"
                      role="progressbar"
                      aria-label="Board completion"
                      aria-valuenow={stats.completionRate}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span style={{ width: `${stats.completionRate}%` }} />
                    </div>
                    <p>
                      <strong>{stats.doneCount}</strong> of {totalIssues} tasks finished
                    </p>
                  </div>
                </div>

                <div className="daily-command-row">
                  <form className="quick-task-form" onSubmit={handleQuickAdd}>
                    <Plus size={18} aria-hidden="true" />
                    <input
                      aria-label="Quick add task"
                      value={quickTaskTitle}
                      onChange={(event) => setQuickTaskTitle(event.target.value)}
                      placeholder={
                        quickTaskSection ? "Add a task to your board…" : "Add a column to start"
                      }
                      disabled={!quickTaskSection || quickAdding}
                      maxLength={200}
                    />
                    <button
                      type="submit"
                      disabled={!quickTaskTitle.trim() || !quickTaskSection || quickAdding}
                    >
                      {quickAdding ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <ArrowRight size={17} />
                      )}
                      <span>Add</span>
                    </button>
                  </form>
                  <button
                    className="daily-detailed-task"
                    type="button"
                    onClick={() => openCreateIssueDialog()}
                    disabled={!quickTaskSection}
                  >
                    <Plus size={16} /> Add details
                  </button>
                </div>

                <div className="daily-lower">
                  <div className="focus-panel">
                    <div className="focus-panel-heading">
                      <div>
                        <span className="section-kicker">THE NEXT MOVE</span>
                        <h2>Pick up where you left off</h2>
                      </div>
                      <span className="focus-count">{focusTasks.length} shown</span>
                    </div>
                    {focusTasks.length ? (
                      <div className="focus-task-list">
                        {focusTasks.map(({ issue, section }) => (
                          <button
                            type="button"
                            className="focus-task"
                            key={issue.id}
                            onClick={() => setSelectedIssue(issue)}
                          >
                            <span className="focus-task-mark" aria-hidden="true" />
                            <span className="focus-task-copy">
                              <strong>{issue.title}</strong>
                              <small>{section.title}</small>
                            </span>
                            <ArrowRight size={16} className="focus-task-arrow" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="focus-empty">
                        <span>All clear for now.</span>
                        <p>Add your first task above, or open the board to plan the next step.</p>
                      </div>
                    )}
                  </div>
                  <div className="snapshot-panel">
                    <span className="section-kicker">AT A GLANCE</span>
                    <h2>Board pulse</h2>
                    <div className="snapshot-line">
                      <span>
                        <i className="snapshot-dot snapshot-dot--todo" />
                        To do
                      </span>
                      <strong>{stats.todoCount}</strong>
                    </div>
                    <div className="snapshot-line">
                      <span>
                        <i className="snapshot-dot snapshot-dot--progress" />
                        In progress
                      </span>
                      <strong>{stats.inProgressCount}</strong>
                    </div>
                    <div className="snapshot-line">
                      <span>
                        <i className="snapshot-dot snapshot-dot--done" />
                        Done
                      </span>
                      <strong>{stats.doneCount}</strong>
                    </div>
                    <div className="snapshot-footer">
                      <span>
                        {totalIssues} tasks in {boardDetail.title}
                      </span>
                      <a href="#board-workspace">
                        View all <ArrowRight size={14} />
                      </a>
                    </div>
                  </div>
                </div>
              </section>

              <section className="board-intro" id="board-workspace">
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
                    title="Add a task (N)"
                  >
                    <Plus />
                    <span>Add task</span>
                  </Button>
                </div>
              </section>

              <div className="board-viewbar" aria-label="Board display options">
                <div className="board-view-switch" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={viewMode === "board" ? "selected" : ""}
                    onClick={() => setViewMode("board")}
                  >
                    Board
                  </button>
                  <button
                    type="button"
                    className={viewMode === "list" ? "selected" : ""}
                    onClick={() => setViewMode("list")}
                  >
                    List
                  </button>
                </div>
                <div className="board-view-filters" role="group" aria-label="Task filter">
                  {(["all", "active", "done"] as const).map((filter) => (
                    <button
                      type="button"
                      key={filter}
                      className={taskFilter === filter ? "selected" : ""}
                      onClick={() => setTaskFilter(filter)}
                    >
                      {filter === "all" ? "All tasks" : filter === "active" ? "Active" : "Done"}
                    </button>
                  ))}
                </div>
                <label className="board-sort">
                  Sort{" "}
                  <select
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as "board" | "az")}
                  >
                    <option value="board">Board order</option>
                    <option value="az">Title A–Z</option>
                  </select>
                </label>
                <span className="board-visible-count">{visibleIssueCount} shown</span>
              </div>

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
                ) : viewMode === "list" ? (
                  <div className="task-list-view">
                    <div className="task-list-heading">
                      <span>Task</span>
                      <span>Stage</span>
                      <span>Comments</span>
                      <span>Open</span>
                    </div>
                    {filteredSections.flatMap((section) =>
                      section.issue.map((issue) => (
                        <button
                          type="button"
                          className="task-list-row"
                          key={issue.id}
                          onClick={() => setSelectedIssue(issue)}
                        >
                          <span className="task-list-title">
                            <span className="task-list-bullet" />
                            {issue.title}
                          </span>
                          <span className="task-list-stage">{section.title}</span>
                          <span>{issue._count?.comments ?? 0}</span>
                          <ArrowRight size={16} />
                        </button>
                      )),
                    )}
                    {visibleIssueCount === 0 && (
                      <div className="task-list-empty">
                        No tasks match this view. Try another filter or search.
                      </div>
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
                        aria-label={section.title}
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
                              <span className="text-muted-foreground/60">
                                {search || taskFilter !== "all"
                                  ? "No matching tasks"
                                  : "No tasks here"}
                              </span>
                              {!search && taskFilter === "all" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openCreateIssueDialog(section.id)}
                                  className="text-foreground hover:text-primary transition-colors"
                                >
                                  <Plus className="h-3.5 w-3.5" /> Add one
                                </Button>
                              )}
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
        <footer className="workspace-footer">
          <span>Made for focused work, one task at a time.</span>
          <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
            Connect with Himanshu on LinkedIn <ArrowRight size={14} />
          </a>
        </footer>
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
