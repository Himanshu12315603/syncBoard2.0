# SyncBoard 2.0

A modern, real-time collaborative project management platform inspired by Trello, built with cutting-edge web technologies. SyncBoard enables teams to plan, track, and manage tasks with live collaboration features.

![SyncBoard](https://img.shields.io/badge/SyncBoard-2.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)

## ✨ Features

- **Real-time Collaboration**: Live board updates with WebSocket synchronization
- **Multi-Workspace Support**: Create and manage multiple organizations/workspaces
- **Kanban Boards**: Drag-and-drop task management with customizable columns
- **Team Management**: Invite members, assign roles (admin/member)
- **Task Tracking**: Create issues with descriptions, move between sections
- **Comments System**: Collaborate on tasks with threaded comments
- **Search Functionality**: Quick search across all tasks and descriptions
- **User Presence**: See team members currently online
- **Responsive Design**: Works seamlessly across desktop and mobile devices
- **JWT Authentication**: Secure token-based authentication
- **AI-Powered Features** (Optional):
  - **Auto-generate task descriptions** from titles using AI
  - **Improve existing descriptions** with AI assistance
  - **Smart task suggestions** based on board content
  - **Comment summarization** for long discussion threads

## 🏗️ Architecture

SyncBoard 2.0 is a monorepo built with **Turborepo** for efficient development and deployment.

### Tech Stack

| Component | Technology |
|-----------|------------|
| **Frontend** | TanStack Start, React 19, Tailwind CSS, Radix UI |
| **Backend** | Express.js, TypeScript |
| **WebSocket** | Native WebSocket Server |
| **Database** | PostgreSQL with Prisma ORM |
| **Auth** | JWT (JSON Web Tokens) |
| **Build Tool** | Turborepo |
| **Package Manager** | Bun |
| **Styling** | Tailwind CSS v4 |

### Project Structure

```
syncBoard2.0/
├── apps/
│   ├── backend/          # Express.js REST API server
│   ├── frontend/         # TanStack Start React application
│   └── ws/               # WebSocket server for real-time sync
├── packages/
│   ├── db/               # Prisma database client & schema
│   ├── ui/               # Shared React UI components
│   ├── eslint-config/    # Shared ESLint configuration
│   └── typescript-config/ # Shared TypeScript configuration
└── turbo.json            # Turborepo configuration
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** >= 18
- **Bun** >= 1.3.6 (recommended package manager)
- **PostgreSQL** database
- **Git**

### Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd syncBoard2.0
   ```

2. **Install dependencies**
   ```bash
   bun install
   ```

3. **Set up environment variables**

   Create a `.env` file in the root directory with the following variables:

   ```env
   # Database
   DATABASE_URL="postgresql://user:password@localhost:5432/syncboard"

   # JWT Secret (generate a strong random string)
   JWT_SECRET="your-super-secret-jwt-key"

   # Backend
   PORT=3000

   # WebSocket
   WS_PORT=8080

   # Frontend URL (for CORS)
   FRONTEND_URL="http://localhost:5173"

   # AI Features (Optional - for AI-powered features)
   VITE_OPENAI_API_KEY="sk-your-openai-api-key-here"
   ```

4. **Set up the database**

   ```bash
   cd packages/db
   bun run generate
   # Run migrations if needed
   npx prisma migrate dev
   ```

5. **Start the development servers**

   Using Turborepo (recommended):
   ```bash
   bun run dev
   ```

   Or start individual services:
   ```bash
   # Terminal 1 - Backend
   cd apps/backend
   bun run dev

   # Terminal 2 - WebSocket
   cd apps/ws
   bun run dev

   # Terminal 3 - Frontend
   cd apps/frontend
   bun run dev
   ```

6. **Access the application**

   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3000
   - WebSocket: ws://localhost:8080

## 📖 Usage

### First Time Setup

1. **Sign Up / Login**: Create an account or log in
2. **Create a Workspace**: Click "Create workspace" in the sidebar
3. **Create a Board**: As an admin, click the "+" button next to "BOARDS"
4. **Add Columns**: Create sections like "To Do", "In Progress", "Done"
5. **Add Tasks**: Click the "+" button in any column to create issues
6. **Invite Team Members**: Use "Team & Invites" to add collaborators

### Daily Workflow

- **Drag & Drop**: Move tasks between columns by dragging
- **Search**: Press `/` to quickly search tasks
- **Collaborate**: See real-time updates when team members make changes
- **Comment**: Add comments to tasks for discussion
- **Switch Workspaces**: Use the workspace dropdown to switch between organizations

### AI-Powered Features (Optional)

SyncBoard includes AI features to enhance your productivity. To enable them, add your OpenAI API key to the `.env` file:

```env
VITE_OPENAI_API_KEY="sk-your-openai-api-key-here"
```

Available AI features:

1. **Generate Task Descriptions**: When creating a new task, click "Generate with AI" to auto-generate a description based on the task title.

2. **Improve Descriptions**: In the task detail dialog, click "Improve with AI" to enhance an existing description with better clarity and structure.

3. **Smart Task Suggestions**: Click the "AI Suggestions" button in the top bar to get intelligent suggestions for tasks you might be missing on your board.

4. **Comment Summarization**: When a task has 3+ comments, click "Summarize" to get an AI-generated summary of the discussion.

## 🔧 Development

### Available Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start all services in development mode |
| `bun run build` | Build all apps and packages |
| `bun run lint` | Run ESLint across the project |
| `bun run format` | Format code with Prettier |
| `bun run check-types` | Run TypeScript type checking |

### Running Specific Services

```bash
# Backend only
turbo dev --filter=backend

# Frontend only
turbo dev --filter=frontend

# WebSocket only
turbo dev --filter=ws
```

### Database Management

```bash
# Generate Prisma client
cd packages/db
bun run generate

# View database in Prisma Studio
npx prisma studio

# Create a new migration
npx prisma migrate dev --name migration_name

# Reset database (WARNING: deletes all data)
npx prisma migrate reset
```

### API Endpoints

#### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user

#### Organizations
- `GET /api/organization` - List user's organizations
- `POST /api/organization` - Create organization
- `POST /api/organization/join` - Join organization with invite code

#### Boards
- `GET /api/board/:orgId` - List boards in organization
- `POST /api/board` - Create board
- `GET /api/board/detail/:boardId` - Get board details
- `PUT /api/board/:boardId` - Update board
- `DELETE /api/board/:boardId` - Delete board

#### Sections
- `POST /api/section` - Create section
- `PUT /api/section/:sectionId` - Update section
- `DELETE /api/section/:sectionId` - Delete section

#### Issues
- `POST /api/issue/:sectionId` - Create issue
- `PUT /api/issue/move` - Move issue between sections
- `PUT /api/issue/:issueId` - Update issue
- `DELETE /api/issue/:issueId` - Delete issue

#### Comments
- `POST /api/comment/:issueId` - Add comment
- `GET /api/comment/:issueId` - Get issue comments

### WebSocket Events

#### Client → Server
- `join` - Join a board room
- `issue_moved` - Notify when issue is moved
- `board_changed` - Notify when board structure changes

#### Server → Client
- `initial_state` - Send current online users
- `join` - User joined the board
- `leave` - User left the board
- `issue_moved` - Issue moved by another user
- `board_changed` - Board structure changed

## 🧪 Testing

```bash
# Run all tests
bun run test

# Run tests in watch mode
bun run test:watch

# Run tests for specific package
cd apps/frontend
bun test
```

## 🏗️ Deployment

### Environment Variables for Production

Make sure to set these in your production environment:

```env
DATABASE_URL="postgresql://..."
JWT_SECRET="production-secret-key"
PORT=3000
WS_PORT=8080
FRONTEND_URL="https://your-domain.com"
```

### Deployment Steps

1. **Build the application**
   ```bash
   bun run build
   ```

2. **Run database migrations**
   ```bash
   cd packages/db
   npx prisma migrate deploy
   ```

3. **Start services**
   ```bash
   # Backend
   cd apps/backend
   bun run start

   # WebSocket
   cd apps/ws
   bun run start

   # Frontend (serve built files)
   cd apps/frontend
   bun run preview
   ```

### Recommended Hosting

- **Frontend**: Vercel, Netlify, or Cloudflare Pages
- **Backend**: Railway, Render, or Fly.io
- **Database**: Neon, Supabase, or Railway Postgres
- **WebSocket**: Same as backend (needs persistent connection)

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines

- Follow the existing code style (ESLint + Prettier)
- Write meaningful commit messages
- Add tests for new features
- Update documentation as needed

## 📝 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- Built with [Turborepo](https://turbo.build/)
- UI components from [Radix UI](https://www.radix-ui.com/)
- Styled with [Tailwind CSS](https://tailwindcss.com/)
- Icons from [Lucide](https://lucide.dev/)

## 📞 Support

For issues, questions, or contributions, please open an issue on GitHub.

---

Made with ❤️ by the SyncBoard team
