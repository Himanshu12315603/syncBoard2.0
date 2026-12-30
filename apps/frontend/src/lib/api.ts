const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const productionApiUrl = "https://syncboard2-0.onrender.com";
const isLocalUrl = (value: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(value);
export const API_URL = (
  !import.meta.env.DEV && (!configuredApiUrl || isLocalUrl(configuredApiUrl))
    ? productionApiUrl
    : configuredApiUrl || "http://localhost:3000"
).replace(/\/$/, "");
export const isApiConfigured = API_URL.length > 0;

// Derive WebSocket URL from API URL for consistency
export const WS_URL = (() => {
  const configuredWsUrl = import.meta.env.VITE_WS_URL?.trim();
  if (
    configuredWsUrl &&
    (import.meta.env.DEV || !/^wss?:\/\/(localhost|127\.0\.0\.1)/i.test(configuredWsUrl))
  ) {
    try {
      const url = new URL(configuredWsUrl);
      if (url.protocol === "https:") url.protocol = "wss:";
      if (url.protocol === "http:") url.protocol = "ws:";
      if (url.pathname === "/") url.pathname = "/ws";
      return url.toString();
    } catch {
      return configuredWsUrl;
    }
  }
  if (!isApiConfigured) return null;
  try {
    const url = new URL(API_URL);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = "/ws";
    url.search = "";
    return url.toString();
  } catch {
    return null;
  }
})();

const TOKEN_KEY = "syncboard_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!isApiConfigured) {
    throw new ApiError(
      0,
      "API_NOT_CONFIGURED",
      "Online features are temporarily unavailable. You can still use the starter board.",
    );
  }
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = token;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new ApiError(res.status, json.error || "REQUEST_FAILED", json.error);
  }
  return json.data as T;
}

export interface UserProfile {
  id: string;
  email: string;
  profile: string | null;
  description: string | null;
}

export interface Organization {
  id: string;
  name: string;
  description: string;
}

export interface MembershipItem {
  id: string;
  userId: string;
  orgId: string;
  role: "admin" | "member";
  organization: Organization;
}

export interface OrgMember {
  id: string;
  userId: string;
  orgId: string;
  role: "admin" | "member";
  user: {
    id: string;
    email: string;
    profilePhoto: string | null;
  };
}

export interface Invitation {
  id: string;
  email: string;
  orgId: string;
  role: "admin" | "member";
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: string;
  org?: { id: string; name: string; description: string };
  inviter?: { id: string; email: string };
}

export interface BoardSummary {
  id: string;
  title: string;
  orgId: string;
}

export interface IssueItem {
  id: string;
  title: string;
  description: string;
  boardId: string;
  sectionId: string;
  _count?: { comments: number };
}

export interface SectionItem {
  id: string;
  title: string;
  boardId: string;
  issue: IssueItem[];
}

export interface BoardDetail {
  id: string;
  title: string;
  orgId: string;
  organization: {
    id: string;
    name: string;
    membership: { role: "admin" | "member" }[];
  };
  section: SectionItem[];
}

export interface CommentItem {
  id: string;
  comment: string;
  issueId: string;
  userId: string | null;
  user: {
    id: string;
    email: string;
    profilePhoto: string | null;
  } | null;
}

export const api = {
  // Auth
  createGuest: () => request<string>("/api/v1/guest", { method: "POST" }),
  signup: (body: { email: string; password: string; profile: string; description: string }) =>
    request<string>("/api/v1/signup", { method: "POST", body: JSON.stringify(body) }),

  signin: (body: { email: string; password: string }) =>
    request<string>("/api/v1/signin", { method: "POST", body: JSON.stringify(body) }),

  getMe: () => request<UserProfile>("/api/v1/user/me"),

  updateMe: (body: { description?: string; profile?: string }) =>
    request<UserProfile>("/api/v1/user/me", {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  // Organizations
  getOrganizations: () => request<{ membership: MembershipItem[] }>("/api/v1/organization"),

  createOrganization: (body: { name: string; description: string }) =>
    request<Organization>("/api/v1/organization/create", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateOrganization: (orgId: string, body: { name?: string; description?: string }) =>
    request<Organization>(`/api/v1/organization/${orgId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteOrganization: (orgId: string) =>
    request<unknown>(`/api/v1/organization/${orgId}`, { method: "DELETE" }),

  // Members & Invitations
  getMembers: (orgId: string) =>
    request<{ membership: OrgMember[] }>(`/api/v1/membership/${orgId}`),

  removeMember: (userId: string, orgId: string) =>
    request<unknown>(`/api/v1/membership/${userId}/${orgId}`, { method: "DELETE" }),

  inviteMember: (body: { email: string; orgId: string }) =>
    request<{ inviteId: string; email: string; orgId: string }>("/api/v1/invite", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getMyInvitations: () => request<Invitation[]>("/api/v1/invitations"),

  getOrgInvitations: (orgId: string) => request<Invitation[]>(`/api/v1/invitations/${orgId}`),

  acceptInvitation: (inviteId: string) =>
    request<unknown>(`/api/v1/accept/${inviteId}`, { method: "POST" }),

  rejectInvitation: (inviteId: string) =>
    request<unknown>(`/api/v1/reject/${inviteId}`, { method: "POST" }),

  // Boards
  getBoards: (orgId: string) =>
    request<{ board: BoardSummary[] }>(`/api/v1/boards?orgId=${encodeURIComponent(orgId)}`),

  getBoardDetail: (boardId: string) => request<BoardDetail>(`/api/v1/boards/${boardId}`),

  createBoard: (body: { title: string; orgId: string }) =>
    request<BoardSummary>("/api/v1/boards", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateBoard: (boardId: string, body: { title: string }) =>
    request<BoardSummary>(`/api/v1/boards/${boardId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteBoard: (boardId: string) =>
    request<unknown>(`/api/v1/boards/${boardId}`, { method: "DELETE" }),

  // Sections
  createSection: (body: { title: string; boardId: string }) =>
    request<SectionItem>("/api/v1/section", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateSection: (sectionId: string, body: { title: string }) =>
    request<SectionItem>(`/api/v1/section/${sectionId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteSection: (sectionId: string) =>
    request<unknown>(`/api/v1/section/${sectionId}`, { method: "DELETE" }),

  // Issues
  createIssue: (sectionId: string, body: { title: string; description: string }) =>
    request<IssueItem>(`/api/v1/issue/${sectionId}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getIssue: (issueId: string) =>
    request<IssueItem & { comments: CommentItem[] }>(`/api/v1/issue/${issueId}`),

  updateIssue: (issueId: string, body: { title?: string; description?: string }) =>
    request<IssueItem>(`/api/v1/issue/${issueId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteIssue: (issueId: string) =>
    request<unknown>(`/api/v1/issue/${issueId}`, { method: "DELETE" }),

  moveIssue: (issueId: string, sectionId: string) =>
    request<IssueItem>(`/api/v1/issue/move/${issueId}/${sectionId}`, {
      method: "PUT",
    }),

  // Comments
  getComments: (issueId: string) => request<CommentItem[]>(`/api/v1/comment/${issueId}`),

  createComment: (issueId: string, body: { comment: string }) =>
    request<CommentItem>(`/api/v1/comment/${issueId}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateComment: (commentId: string, body: { comment: string }) =>
    request<CommentItem>(`/api/v1/comment/${commentId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteComment: (commentId: string) =>
    request<unknown>(`/api/v1/comment/${commentId}`, { method: "DELETE" }),
};
