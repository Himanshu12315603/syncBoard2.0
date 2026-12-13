import express from "express";
import cors from "cors";
import authRouter from "./src/authentication";
import boardRouter from "./src/board";
import organizationRouter from "./src/organization";
import orgMemberRouter from "./src/orgMember";
import sectionRouter from "./src/section";
import issueRouter from "./src/issue";
import commentRouter from "./src/comment";
import { errorHandler } from "./helper/errorHandler";

const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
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

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
