import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBoardWebSocket } from "@/hooks/use-board-ws";

vi.mock("@/lib/api", () => ({ WS_URL: "wss://example.com/ws", getToken: () => "test-token" }));

class FakeWebSocket {
  static OPEN = 1;
  readyState = FakeWebSocket.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn(() => this.onclose?.({ code: 1000, reason: "" }));

  constructor(public url: string) {
    instances.push(this);
  }
}

const instances: FakeWebSocket[] = [];
const originalWebSocket = globalThis.WebSocket;

afterEach(() => {
  globalThis.WebSocket = originalWebSocket;
  instances.length = 0;
});

describe("board WebSocket", () => {
  it("shows live only after the board join succeeds, and reports access errors", () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    const { result, unmount } = renderHook(() => useBoardWebSocket({ boardId: "board-1" }));
    const socket = instances[0]!;
    expect(socket.url).toContain("token=test-token");
    expect(result.current.connectionStatus).toBe("connecting");

    act(() => socket.onopen?.());
    expect(result.current.connectionStatus).toBe("connecting");
    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ type: "join", boardId: "board-1" }));

    act(() => socket.onmessage?.({ data: JSON.stringify({ type: "joined", boardId: "board-1" }) }));
    expect(result.current.connectionStatus).toBe("live");

    act(() => socket.onclose?.({ code: 1008, reason: "Board access denied" }));
    expect(result.current.connectionStatus).toBe("access-denied");
    expect(result.current.connectionMessage).toBe("Board access denied");
    unmount();
  });

  it("keeps workspace presence and task activity current", () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    const { result, unmount } = renderHook(() => useBoardWebSocket({ boardId: "board-1" }));
    const socket = instances[0]!;
    act(() => socket.onopen?.());
    act(() => socket.onmessage?.({ data: JSON.stringify({ type: "joined", boardId: "board-1" }) }));
    act(() =>
      socket.onmessage?.({
        data: JSON.stringify({
          type: "initial_state",
          users: [
            {
              id: "person-2",
              email: "alex@example.com",
              boardTitle: "Launch",
              activity: { type: "board" },
            },
          ],
        }),
      }),
    );
    expect(result.current.onlineUsers).toHaveLength(1);

    act(() =>
      socket.onmessage?.({
        data: JSON.stringify({
          type: "presence_activity",
          user: {
            id: "person-2",
            email: "alex@example.com",
            boardTitle: "Launch",
            activity: { type: "viewing_issue", issueId: "issue-1", issueTitle: "Write copy" },
          },
        }),
      }),
    );
    expect(result.current.onlineUsers[0]?.activity).toEqual({
      type: "viewing_issue",
      issueId: "issue-1",
      issueTitle: "Write copy",
    });

    act(() => result.current.sendActivity("viewing_issue", "issue-2"));
    expect(socket.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "activity", state: "viewing_issue", issueId: "issue-2" }),
    );

    act(() =>
      socket.onmessage?.({ data: JSON.stringify({ type: "presence_leave", id: "person-2" }) }),
    );
    expect(result.current.onlineUsers).toHaveLength(0);
    unmount();
  });
});
