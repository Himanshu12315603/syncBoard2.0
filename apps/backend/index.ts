import express from "express";
import cors from "cors";
import { createServer } from "http";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import jwt from "jsonwebtoken";
import authRouter from "./src/authentication";
import boardRouter from "./src/board";
import organizationRouter from "./src/organization";
import orgMemberRouter from "./src/orgMember";
import sectionRouter from "./src/section";
import issueRouter from "./src/issue";
import commentRouter from "./src/comment";
import { errorHandler } from "./helper/errorHandler";
import { prisma } from "db/client";

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is not set");
}

const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://syncboard2.vercel.app",
  ...(process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",").map((origin) =>
        origin.trim().replace(/\/$/, ""),
      )
    : []),
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin.replace(/\/$/, "")) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  }),
);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use(authRouter);
app.use(boardRouter);
app.use(organizationRouter);
app.use(orgMemberRouter);
app.use(sectionRouter);
app.use(issueRouter);
app.use(commentRouter);

app.use(errorHandler);

const PORT = Number(process.env.PORT) || 3000;

const server = createServer(app);

// WebSocket Server Integration
const wss = new WebSocketServer({ server, path: "/ws" });

interface OnlineUser {
  id: string;
  email: string;
  profile: string | null;
}

type UserActivity =
  | { type: "board" }
  | { type: "creating_issue" }
  | { type: "viewing_issue"; issueId: string; issueTitle: string };

interface ConnectedUser extends OnlineUser {
  socket: WebSocket;
  boardId: string;
  boardTitle: string;
  orgId: string;
  activity: UserActivity;
}

const boards: Record<string, ConnectedUser[]> = {};
const joinedRooms = new Map<WebSocket, string>();
const connectedUsers = () => Object.values(boards).flat();
const presenceUser = (member: ConnectedUser) => ({
  id: member.id,
  email: member.email,
  profile: member.profile,
  boardId: member.boardId,
  boardTitle: member.boardTitle,
  activity: member.activity,
});
const broadcastPresence = (
  orgId: string,
  message: unknown,
  except?: WebSocket,
) => {
  const payload = JSON.stringify(message);
  connectedUsers().forEach((member) => {
    if (
      member.orgId === orgId &&
      member.socket !== except &&
      member.socket.readyState === WebSocket.OPEN
    ) {
      member.socket.send(payload);
    }
  });
};

wss.on("connection", async (socket, req) => {
  socket.on("error", (error) => console.error("WebSocket error:", error));
  const url = new URL(req.url || "", `http://${req.headers.host}`);
  const token = url.searchParams.get("token");

  if (!token) {
    socket.close(1008, "Authentication required");
    return;
  }

  let payload: { id: string; email: string };

  try {
    payload = jwt.verify(token, JWT_SECRET) as { id: string; email: string };
  } catch {
    socket.close(1008, "Invalid token");
    return;
  }

  // A client can send "join" as soon as the upgrade completes. Keep those
  // messages while the user lookup runs so a slow database cannot drop them.
  const pendingMessages: RawData[] = [];
  let messageHandler: ((data: RawData) => Promise<void>) | null = null;
  let messageQueue: Promise<void> = Promise.resolve();
  const enqueueMessage = (data: RawData) => {
    messageQueue = messageQueue.then(async () => {
      await messageHandler?.(data);
    });
  };
  socket.on("message", (data) => {
    if (messageHandler) {
      enqueueMessage(data);
    } else if (pendingMessages.length < 20) {
      pendingMessages.push(data);
    } else {
      socket.close(1008, "Too many pending messages");
    }
  });

  let user;
  try {
    user = await prisma.user.findUnique({ where: { id: payload.id } });
  } catch (error) {
    console.error("WebSocket user lookup failed:", error);
    socket.close(1011, "Server unavailable");
    return;
  }

  if (!user) {
    socket.close(1008, "User not found");
    return;
  }
  if (socket.readyState !== WebSocket.OPEN) return;

  messageHandler = async (data) => {
    try {
      const parsedData = JSON.parse(data.toString());

      if (parsedData.type === "ping") {
        if (socket.readyState === WebSocket.OPEN)
          socket.send(JSON.stringify({ type: "pong" }));
        return;
      }

      if (parsedData.type === "join") {
        const boardId = parsedData.boardId;
        if (typeof boardId !== "string" || !boardId) {
          socket.close(1008, "Invalid board");
          return;
        }

        // Verify user has access to this board
        const board = await prisma.boards.findFirst({
          where: {
            id: boardId,
            organization: {
              membership: {
                some: {
                  userId: payload.id,
                },
              },
            },
          },
        });

        if (!board) {
          socket.close(1008, "Board access denied");
          return;
        }

        // A repeated join from the same socket should not duplicate presence.
        if (joinedRooms.get(socket) === boardId) return;

        // Leave previous board if different
        const previousBoardId = joinedRooms.get(socket);
        if (
          previousBoardId &&
          previousBoardId !== boardId &&
          boards[previousBoardId]
        ) {
          const previousMember = boards[previousBoardId].find(
            (member) => member.socket === socket,
          );
          boards[previousBoardId] = boards[previousBoardId].filter(
            (member) => member.socket !== socket,
          );

          boards[previousBoardId].forEach((member) => {
            if (member.socket.readyState === WebSocket.OPEN) {
              member.socket.send(
                JSON.stringify({ type: "leave", id: payload.id }),
              );
            }
          });

          if (boards[previousBoardId].length === 0) {
            delete boards[previousBoardId];
          }
          if (previousMember && previousMember.orgId !== board.orgId) {
            broadcastPresence(
              previousMember.orgId,
              { type: "presence_leave", id: payload.id },
              socket,
            );
          }
        }

        joinedRooms.set(socket, boardId);

        if (!boards[boardId]) {
          boards[boardId] = [];
        }

        // Notify existing members
        boards[boardId].forEach(({ socket: memberSocket }) => {
          if (memberSocket.readyState === WebSocket.OPEN) {
            memberSocket.send(
              JSON.stringify({
                type: "join",
                id: payload.id,
                email: user.email,
                profile: user.profilePhoto,
              }),
            );
          }
        });

        // Add new member
        const connectedUser: ConnectedUser = {
          id: payload.id,
          email: user.email,
          profile: user.profilePhoto,
          socket,
          boardId,
          boardTitle: board.title,
          orgId: board.orgId,
          activity: { type: "board" },
        };
        boards[boardId].push(connectedUser);

        broadcastPresence(
          board.orgId,
          { type: "presence_join", user: presenceUser(connectedUser) },
          socket,
        );

        // Send initial state to new member
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "joined", boardId }));
          socket.send(
            JSON.stringify({
              type: "initial_state",
              users: Array.from(
                new Map(
                  connectedUsers()
                    .filter(
                      (member) =>
                        member.orgId === board.orgId &&
                        member.id !== payload.id &&
                        member.socket.readyState === WebSocket.OPEN,
                    )
                    .map((member) => [member.id, presenceUser(member)]),
                ).values(),
              ),
            }),
          );
        }
      } else if (parsedData.type === "activity") {
        const boardId = joinedRooms.get(socket);
        const member =
          boardId && boards[boardId]?.find((item) => item.socket === socket);
        if (!member) return;

        let activity: UserActivity = { type: "board" };
        if (parsedData.state === "creating_issue") {
          activity = { type: "creating_issue" };
        } else if (
          parsedData.state === "viewing_issue" &&
          typeof parsedData.issueId === "string"
        ) {
          const issue = await prisma.issue.findFirst({
            where: { id: parsedData.issueId, boardId: member.boardId },
            select: { id: true, title: true },
          });
          if (issue)
            activity = {
              type: "viewing_issue",
              issueId: issue.id,
              issueTitle: issue.title,
            };
        }
        member.activity = activity;
        broadcastPresence(
          member.orgId,
          { type: "presence_activity", user: presenceUser(member) },
          socket,
        );
      } else if (parsedData.type === "issue_moved") {
        const boardId = joinedRooms.get(socket);
        if (!boardId || !boards[boardId]) return;

        boards[boardId]
          .filter((member) => member.socket !== socket)
          .forEach((member) => {
            if (member.socket.readyState === WebSocket.OPEN) {
              member.socket.send(
                JSON.stringify({
                  type: "issue_moved",
                  issueId: parsedData.issueId,
                  sectionId: parsedData.sectionId,
                }),
              );
            }
          });
      } else if (parsedData.type === "board_changed") {
        const boardId = joinedRooms.get(socket);
        if (!boardId || !boards[boardId]) return;

        boards[boardId]
          .filter((member) => member.socket !== socket)
          .forEach((member) => {
            if (member.socket.readyState === WebSocket.OPEN) {
              member.socket.send(JSON.stringify({ type: "board_changed" }));
            }
          });
      }
    } catch (error) {
      console.error("Failed to handle WebSocket message:", error);
      if (socket.readyState === WebSocket.OPEN)
        socket.close(1011, "Board sync unavailable");
    }
  };

  for (const data of pendingMessages) enqueueMessage(data);
  pendingMessages.length = 0;

  socket.on("close", () => {
    const joinedRoom = joinedRooms.get(socket);
    joinedRooms.delete(socket);
    if (!joinedRoom || !boards[joinedRoom]) return;

    const leaving = boards[joinedRoom].find((user) => user.socket === socket);

    boards[joinedRoom] = boards[joinedRoom].filter(
      (user) => user.socket !== socket,
    );

    if (leaving) {
      boards[joinedRoom].forEach((member) => {
        if (member.socket.readyState === WebSocket.OPEN) {
          member.socket.send(JSON.stringify({ type: "leave", id: leaving.id }));
        }
      });
      const remainingSession = connectedUsers().find(
        (member) => member.orgId === leaving.orgId && member.id === leaving.id,
      );
      broadcastPresence(
        leaving.orgId,
        remainingSession
          ? { type: "presence_join", user: presenceUser(remainingSession) }
          : { type: "presence_leave", id: leaving.id },
        socket,
      );
    }

    if (boards[joinedRoom].length === 0) {
      delete boards[joinedRoom];
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket endpoint: ws://0.0.0.0:${PORT}/ws`);
});
