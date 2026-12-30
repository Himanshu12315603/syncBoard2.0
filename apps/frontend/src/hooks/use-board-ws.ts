import { useCallback, useEffect, useRef, useState } from "react";
import { WS_URL, getToken } from "@/lib/api";

export interface OnlineUser {
  id: string;
  email?: string;
  profile?: string | null;
  boardId?: string;
  boardTitle?: string;
  activity?:
    | { type: "board" }
    | { type: "creating_issue" }
    | { type: "viewing_issue"; issueId: string; issueTitle: string };
}

interface UseBoardWsOptions {
  boardId: string | null;
  onIssueMoved?: (issueId: string, sectionId: string) => void;
  onBoardChanged?: () => void;
}

export type ConnectionStatus =
  "idle" | "connecting" | "live" | "reconnecting" | "unavailable" | "access-denied";

export function useBoardWebSocket({ boardId, onIssueMoved, onBoardChanged }: UseBoardWsOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("idle");
  const [connectionMessage, setConnectionMessage] = useState(
    "Select a board to start live updates.",
  );
  const [retryNonce, setRetryNonce] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);

  const onIssueMovedRef = useRef(onIssueMoved);
  const onBoardChangedRef = useRef(onBoardChanged);
  onIssueMovedRef.current = onIssueMoved;
  onBoardChangedRef.current = onBoardChanged;

  useEffect(() => {
    const token = getToken();
    if (!token || !boardId) {
      setConnectionStatus("idle");
      setConnectionMessage(
        !boardId ? "Select a board to start live updates." : "Sign in to use live updates.",
      );
      setOnlineUsers([]);
      return;
    }
    if (!WS_URL || (window.location.protocol === "https:" && WS_URL.startsWith("ws:"))) {
      setConnectionStatus("unavailable");
      setConnectionMessage("Live updates need a secure backend URL. Check VITE_API_URL.");
      return;
    }
    try {
      const parsed = new URL(WS_URL);
      if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:")
        throw new Error("Invalid WebSocket protocol");
    } catch {
      setConnectionStatus("unavailable");
      setConnectionMessage("The live connection URL is invalid. Check VITE_WS_URL.");
      return;
    }

    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let joinTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;
    const endpoint = WS_URL;

    const clearSocketTimers = () => {
      if (joinTimer) clearTimeout(joinTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
    };

    const connect = () => {
      setConnectionStatus(attempts ? "reconnecting" : "connecting");
      setConnectionMessage(
        attempts ? "Reconnecting to live updates..." : "Connecting to live updates...",
      );
      const url = new URL(endpoint);
      url.searchParams.set("token", token);
      const ws = new WebSocket(url.toString());
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "join", boardId }));
        joinTimer = setTimeout(() => ws.close(4000, "Board join timed out"), 20000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "joined" || msg.type === "initial_state") {
            if (joinTimer) clearTimeout(joinTimer);
            joinTimer = null;
            attempts = 0;
            setConnectionStatus("live");
            setConnectionMessage("Live updates are working for this board.");
            if (!heartbeatTimer) {
              heartbeatTimer = setInterval(() => {
                if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
              }, 25000);
            }
          }
          if (msg.type === "initial_state") {
            const users: OnlineUser[] = Array.isArray(msg.users)
              ? msg.users.map((u: string | OnlineUser) => (typeof u === "string" ? { id: u } : u))
              : [];
            setOnlineUsers(users);
          } else if (msg.type === "presence_join" || msg.type === "presence_activity") {
            const user = msg.user as OnlineUser | undefined;
            if (!user?.id) return;
            setOnlineUsers((prev) => {
              const existing = prev.find((item) => item.id === user.id);
              return existing
                ? prev.map((item) => (item.id === user.id ? { ...item, ...user } : item))
                : [...prev, user];
            });
          } else if (msg.type === "presence_leave") {
            setOnlineUsers((prev) => prev.filter((u) => u.id !== msg.id));
          } else if (msg.type === "issue_moved") {
            onIssueMovedRef.current?.(msg.issueId, msg.sectionId);
          } else if (msg.type === "board_changed") {
            onBoardChangedRef.current?.();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = (event) => {
        clearSocketTimers();
        if (wsRef.current === ws) wsRef.current = null;
        setOnlineUsers([]);
        if (closedByCleanup) return;
        if (event.code === 1008) {
          setConnectionStatus("access-denied");
          setConnectionMessage(event.reason || "This board is not available to your account.");
          return;
        }
        if (getToken() !== token) {
          setConnectionStatus("access-denied");
          setConnectionMessage("Your session changed. Reload to reconnect live updates.");
          return;
        }
        setConnectionStatus("reconnecting");
        const endpointUrl = new URL(endpoint);
        setConnectionMessage(
          event.code === 1006
            ? `Cannot reach ${endpointUrl.host}${endpointUrl.pathname} (1006). Retrying live sync...`
            : event.code === 1011
              ? "The live server could not join this board (1011). Retrying..."
              : event.code === 4000
                ? "Board join timed out. Retrying live sync..."
                : `Live connection closed (${event.code}). Retrying...`,
        );
        const delay = Math.min(1000 * 2 ** attempts, 30000);
        attempts += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // The close event decides whether a retry is appropriate.
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearSocketTimers();
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [boardId, retryNonce]);

  const sendIssueMoved = useCallback((issueId: string, sectionId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "issue_moved", issueId, sectionId }));
    }
  }, []);

  const sendBoardChanged = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "board_changed" }));
    }
  }, []);

  const sendActivity = useCallback(
    (state: "board" | "creating_issue" | "viewing_issue", issueId?: string) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: "activity", state, ...(issueId ? { issueId } : {}) }),
        );
      }
    },
    [],
  );

  return {
    isConnected: connectionStatus === "live",
    connectionStatus,
    connectionMessage,
    retryConnection: () => setRetryNonce((current) => current + 1),
    onlineUsers,
    sendIssueMoved,
    sendBoardChanged,
    sendActivity,
  };
}
