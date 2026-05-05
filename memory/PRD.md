# TaskFlow — Project Management Web App

## Original Problem Statement
Build a web app where users can create projects, assign tasks, and track progress with role-based access (Admin/Member).
Key Features: Authentication (Signup/Login), Project & team management, Task creation/assignment/status tracking, Dashboard (tasks, status, overdue).
Requirements: REST APIs + Database (SQL/NoSQL), Proper validations & relationships, RBAC (React + Vite).

## User Choices
- Auth: JWT-based custom auth
- DB: MongoDB
- Build tool: React + Vite (migrated from CRA)
- Theme: Colorful / playful — designer chose Neo-Brutalist pastel palette (Outfit + IBM Plex Mono)
- Nice-to-haves: Comments on tasks

## Architecture
- **Backend**: FastAPI (`/app/backend/server.py`), JWT (httpOnly cookies + Bearer), bcrypt password hashing, Motor (async MongoDB).
- **Frontend**: React 19 + Vite 8, React Router 7, Tailwind CSS (Neo-Brutalist styles in `index.css`), Sonner toasts, lucide-react icons.
- **Data**: UUID `id` fields everywhere (no ObjectId leaks). Collections: `users`, `projects`, `tasks`, `comments`.
- **RBAC**:
  - `admin` role: full access to all projects/tasks; can delete any project/task.
  - `member` role: can only see projects they own or are a member of; can update status of tasks assigned to them; project owner can manage members & delete their own projects/tasks.
  - First registered user is promoted to `admin` automatically; additional admin is seeded via `.env` (`admin@taskflow.com / admin123`).

## Implemented Features (2026-02-05)
- Auth: register, login, logout, /me (JWT cookies + token)
- Projects: CRUD + list with aggregated task stats
- Members: add by email, remove (owner/admin only)
- Tasks: CRUD, kanban by status (todo / in_progress / done), due date, assignee
- Task Drawer: inline edit (admin/owner), status change (assignee or admin/owner), delete
- Comments: threaded comments per task with author + timestamp
- Dashboard: totals + by-status + overdue + recent + my tasks
- My Tasks page
- Neo-brutalist design system (sidebar layout, pastel palette, Outfit + IBM Plex Mono fonts, split-screen auth)
- **Email notifications via Resend** (non-blocking BackgroundTasks):
  - Task assignment → emails the assignee (on create + on assignee change via PATCH)
  - New comment → emails task assignee + all prior commenters (deduped, excluding the commenter)
  - Branded HTML templates in `/app/backend/email_service.py`
  - Failures are logged, never crash the API
  - Sender: `onboarding@resend.dev` (testing mode — Resend only delivers to the account owner's verified email until a domain is verified)

## Seeded / Test Credentials
See `/app/memory/test_credentials.md`.

## Backlog (Priority order)
- P1: Drag-and-drop between kanban columns
- P1: Inline role change via admin panel (API exists, UI pending)
- P2: Email notifications on task assignment
- P2: File attachments on tasks (object storage)
- P2: Task activity log
- P3: Project archive/restore

## Next Tasks
- Run full end-to-end testing via testing agent
- Polish mobile layout for sidebar
- Add project owner transfer
