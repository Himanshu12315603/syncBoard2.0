import { useCallback, useEffect, useRef, useState } from "react";
import { WS_URL, getToken } from "@/lib/api";

export interface OnlineUser {
  id: string;
  email?: string;
  profile?: string | null;
}

interface UseBoardWsOptions {
  boardId: string | null;
  onIssueMoved?: (issueId: string, sectionId: string) => void;
  onBoardChanged?: () => void;
}

export function useBoardWebSocket({
  boardId,
  onIssueMoved,
  onBoardChanged,
}: UseBoardWsOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);

  const onIssueMovedRef = useRef(onIssueMoved);
  const onBoardChangedRef = useRef(onBoardChanged);
  onIssueMovedRef.current = onIssueMoved;
  onBoardChangedRef.current = onBoardChanged;

  useEffect(() => {
    const token = getToken();
    if (!token || !boardId) {
      setIsConnected(false);
      setOnlineUsers([]);
      return;
    }

    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        ws.send(JSON.stringify({ type: "join", boardId }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "initial_state") {
            const users: OnlineUser[] = Array.isArray(msg.users)
              ? msg.users.map((u: string | OnlineUser) =>
                  typeof u === "string" ? { id: u } : u,
                )
              : [];
            setOnlineUsers(users);
          } else if (msg.type === "join") {
            setOnlineUsers((prev) => {
              if (prev.some((u) => u.id === msg.id)) return prev;
              return [...prev, { id: msg.id, email: msg.email, profile: msg.profile }];
            });
          } else if (msg.type === "leave") {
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

      ws.onclose = () => {
        setIsConnected(false);
        if (!closedByCleanup) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [boardId]);

  const sendIssueMoved = useCallback((issueId: string, sectionId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "issue_moved", issueId, sectionId }),
      );
    }
  }, []);

  const sendBoardChanged = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "board_changed" }));
    }
  }, []);

  return {
    isConnected,
    onlineUsers,
    sendIssueMoved,
    sendBoardChanged,
  };
}
