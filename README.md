# TaskFlow

A colorful, Neo-Brutalist project management web app where teams create projects, assign tasks, track progress on a kanban board, and collaborate through comments — with role-based access (Admin / Member) and email notifications.

![Stack](https://img.shields.io/badge/stack-React%20Vite%20%7C%20FastAPI%20%7C%20MongoDB-fef08a?style=for-the-badge&labelColor=09090b)
![Auth](https://img.shields.io/badge/auth-JWT%20%2B%20bcrypt-a7f3d0?style=for-the-badge&labelColor=09090b)
![Email](https://img.shields.io/badge/email-Resend-ddd6fe?style=for-the-badge&labelColor=09090b)

---

## Table of Contents
1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [Architecture](#architecture)
5. [Data Model](#data-model)
6. [Role-Based Access Control](#role-based-access-control)
7. [REST API Reference](#rest-api-reference)
8. [Frontend Walkthrough](#frontend-walkthrough)
9. [Email Notifications (Resend)](#email-notifications-resend)
10. [Environment Variables](#environment-variables)
11. [Running Locally](#running-locally)
12. [Testing](#testing)
13. [Roadmap](#roadmap)

---

## Features

- **Authentication** — Email/password signup & login with JWT (httpOnly cookies + Bearer fallback), bcrypt password hashing, automatic admin seeding on startup.
- **Role-Based Access Control** — `admin` and `member` roles. Admins see and manage everything; members only see projects they own or are part of.
- **Projects** — Create, list, view, delete. Each project shows aggregated task statistics (total / todo / in-progress / done / overdue).
- **Team Management** — Project owners and admins can add members by email and remove them.
- **Tasks** — Create, edit, delete with title, description, status (`todo` → `in_progress` → `done`), due date, and assignee. Members can update the status of tasks assigned to them; admins / project owners can change everything.
- **Kanban Board** — Three-column kanban view per project for instant status visibility.
- **Comments** — Threaded comments on each task with author info and timestamps.
- **Dashboard** — Personal cockpit: totals, by-status breakdown, overdue tasks, recent activity, and "my tasks".
- **Overdue Detection** — Any task with a due date in the past and a status other than `done` is flagged as overdue across the UI.
- **Email Notifications** — Powered by [Resend](https://resend.com). Sent (non-blocking) when a task is assigned and when a new comment is added on a task.
- **Neo-Brutalist Design** — Outfit + IBM Plex Mono typography, pastel palette (mint / lavender / lemon / peach), 2 px black borders with hard offset shadows.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, **Vite 8**, React Router 7, Tailwind CSS, shadcn/ui (Radix), lucide-react, Sonner toasts, axios, date-fns |
| Backend | FastAPI, Motor (async MongoDB driver), Pydantic v2, PyJWT, bcrypt, Resend SDK |
| Database | MongoDB (collections: `users`, `projects`, `tasks`, `comments`) |
| Email | Resend transactional email API |
| Process supervision | supervisord (`backend`, `frontend`, `mongodb`) |

---

## Project Structure

```
/app
├── backend/
│   ├── server.py            # FastAPI app: auth, projects, tasks, comments, dashboard
│   ├── email_service.py     # Resend email helpers + HTML templates
│   ├── requirements.txt
│   └── .env                 # MONGO_URL, JWT_SECRET, RESEND_API_KEY, ...
├── frontend/
│   ├── index.html           # Vite entry HTML (loads /src/main.jsx)
│   ├── vite.config.js       # Vite config with REACT_APP_ envPrefix + @ alias
│   ├── package.json
│   └── src/
│       ├── main.jsx         # ReactDOM root
│       ├── App.jsx          # Router + AuthProvider + protected routes
│       ├── index.css        # Tailwind base + Neo-Brutalist component classes
│       ├── lib/
│       │   ├── api.js       # axios instance with withCredentials
│       │   └── utils.js     # cn() helper for Tailwind class merging
│       ├── contexts/
│       │   └── AuthContext.jsx
│       ├── components/
│       │   ├── Layout.jsx   # Sidebar + outlet
│       │   └── ui/          # shadcn primitives (Select, Calendar, Popover, …)
│       └── pages/
│           ├── Login.jsx
│           ├── Register.jsx
│           ├── Dashboard.jsx
│           ├── Projects.jsx
│           ├── ProjectDetail.jsx   # Kanban + task drawer + comments + members
│           └── MyTasks.jsx
└── memory/
    ├── PRD.md
    └── test_credentials.md
```

---

## Architecture

```
Browser ──► Vite dev server (3000) ──► serves React SPA
   │
   ▼ (axios, withCredentials:true)
Kubernetes Ingress
   │
   ▼ /api/* requests
FastAPI (uvicorn, 8001) ──► Motor ──► MongoDB
       │
       └─► BackgroundTasks ──► Resend HTTP API (transactional emails)
```

Key design choices:

- **UUIDs as primary keys.** Every document stores a `id: str` (UUID4). MongoDB's internal `_id` (ObjectId) is excluded from every read with `{"_id": 0}` projections — so no `ObjectId` ever leaks into the API response or accidentally serializes to JSON.
- **JWT in httpOnly cookies + Bearer fallback.** The frontend uses `withCredentials: true` so the browser ships the cookie automatically; the API also accepts an `Authorization: Bearer <token>` header for non-browser clients (curl, mobile, tests).
- **Non-blocking emails.** `BackgroundTasks` plus `asyncio.to_thread(resend.Emails.send, …)` keep request handlers fast. Email failures (missing key, rate limits, unverified domain) are logged but never break the request.
- **First-user-becomes-admin + seeded admin.** On startup, an admin is seeded from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. If the very first signup happens before seeding, that user is auto-promoted to admin.

---

## Data Model

```
User
  id            str (UUID, primary key)
  email         str (unique, lowercased)
  name          str
  password_hash str (bcrypt)
  role          "admin" | "member"
  created_at    iso8601 str

Project
  id            str (UUID)
  name          str
  description   str
  owner_id      str (User.id)
  member_ids    list[str] (User.id) — always includes owner
  created_at    iso8601 str

Task
  id            str (UUID)
  project_id    str (Project.id)
  title         str
  description   str
  status        "todo" | "in_progress" | "done"
  assignee_id   str | null  (must be in project.member_ids)
  due_date      "YYYY-MM-DD" | null
  created_by    str (User.id)
  created_at    iso8601 str
  updated_at    iso8601 str

Comment
  id            str (UUID)
  task_id       str (Task.id)
  project_id    str (Project.id)   # denormalized for fast queries
  author_id     str (User.id)
  text          str
  created_at    iso8601 str
```

Indexes (created on startup):

- `users.email` (unique)
- `projects.owner_id`, `projects.member_ids`
- `tasks.project_id`, `tasks.assignee_id`
- `comments.task_id`

---

## Role-Based Access Control

| Action | Admin | Project Owner | Project Member | Non-member |
|---|---|---|---|---|
| List all projects | ✅ all | only own + member-of | only own + member-of | — |
| Create project | ✅ (becomes owner) | ✅ | ✅ | ✅ |
| View / open a project | ✅ | ✅ | ✅ | ❌ 403 |
| Delete project | ✅ | ✅ | ❌ | ❌ |
| Add / remove members | ✅ | ✅ | ❌ | ❌ |
| Create a task | ✅ | ✅ | ✅ | ❌ |
| Edit task title / desc / assignee / due date | ✅ | ✅ | ❌ | ❌ |
| Change task status | ✅ | ✅ | ✅ *only if assigned to me* | ❌ |
| Delete a task | ✅ | ✅ | ❌ | ❌ |
| Comment on a task | ✅ | ✅ | ✅ | ❌ |

The owner of a project cannot be removed from `member_ids`. RBAC is enforced server-side on every endpoint — the UI just hides controls.

---

## REST API Reference

All routes are prefixed with `/api`.

### Auth
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Sign up. Sets httpOnly cookies, returns `{user, access_token}`. |
| POST | `/auth/login` | Log in. Same response shape as register. |
| POST | `/auth/logout` | Clear cookies. (Auth required.) |
| GET  | `/auth/me` | Return current user. (Auth required.) |

### Users
| Method | Path | Description |
|---|---|---|
| GET | `/users` | List users (used as the assignee dropdown source). |

### Projects
| Method | Path | Description |
|---|---|---|
| POST   | `/projects` | Create. The creator becomes the owner. |
| GET    | `/projects` | List visible projects with aggregated task `stats`. |
| GET    | `/projects/{id}` | Get project including hydrated `members[]`. |
| DELETE | `/projects/{id}` | Owner / admin only. Cascades tasks + comments. |
| POST   | `/projects/{id}/members` | Add member by email. Owner / admin only. |
| DELETE | `/projects/{id}/members/{user_id}` | Remove member. Cannot remove owner. |

### Tasks
| Method | Path | Description |
|---|---|---|
| POST   | `/projects/{id}/tasks` | Create task. Assignee must be a project member. Triggers assignment email. |
| GET    | `/projects/{id}/tasks` | List tasks for the project. |
| PATCH  | `/tasks/{id}` | Partial update. Members may only flip `status` on their own assigned tasks. Triggers assignment email if `assignee_id` changes. |
| DELETE | `/tasks/{id}` | Owner / admin only. |

### Comments
| Method | Path | Description |
|---|---|---|
| GET  | `/tasks/{id}/comments` | List with hydrated `author`. |
| POST | `/tasks/{id}/comments` | Add a comment. Triggers comment email to assignee + prior commenters. |

### Dashboard
| Method | Path | Description |
|---|---|---|
| GET | `/dashboard` | Returns `stats`, `projects_count`, `recent_tasks`, `my_tasks`, `overdue_tasks`. Scope respects RBAC. |

### Admin
| Method | Path | Description |
|---|---|---|
| POST | `/admin/users/{user_id}/role?role=admin\|member` | Promote / demote. Admin only. |

---

## Frontend Walkthrough

- **`App.jsx`** sets up `BrowserRouter`, the `<AuthProvider>`, and route guards (`RequireAuth`, `RedirectIfAuthed`). Authenticated routes are rendered inside `Layout`.
- **`AuthContext.jsx`** boots by calling `GET /auth/me` and tracks one of three states: `null` (loading), `false` (unauthenticated), or the user object.
- **`Layout.jsx`** is a sidebar shell with three nav links (Dashboard / Projects / My Tasks), the user pill (with role badge), and a logout button.
- **`Dashboard.jsx`** renders 6 stat cards in a bento grid (Projects, Total, To do, In progress, Done, Overdue) plus three sections: My tasks, Overdue, Recent activity.
- **`Projects.jsx`** is a card grid with per-project stats and a `Create project` dialog. Each card uses a deterministic pastel header so the same project always looks the same.
- **`ProjectDetail.jsx`** is the heart of the app:
  - Tabs: **Tasks** (kanban) + **Members** (list with role badges).
  - **Create-task dialog** with shadcn `Select` for status / assignee and a Popover-wrapped shadcn `Calendar` for due date.
  - **Task drawer** opens on the right with inline editing (admin / owner only), status select (assignee or admin / owner), and a comment thread.
- **`MyTasks.jsx`** is a focused list of every task assigned to the current user across all projects.

Design system specifics live in `src/index.css` under `.nb-card`, `.nb-btn`, `.nb-input`, `.nb-badge`. Tailwind's arbitrary CSS-variable values (`bg-[var(--tf-secondary)]`) are used everywhere for the pastel palette.

---

## Email Notifications (Resend)

`backend/email_service.py` exposes:

- `send_email(to, subject, html)` — dispatches a single email through `asyncio.to_thread`.
- `render_assignment(...)` — HTML template for a "you were assigned a task" email.
- `render_comment(...)` — HTML template for a "new comment on …" email.

It's wired into `server.py` via FastAPI `BackgroundTasks`:

| Trigger | Recipients |
|---|---|
| `POST /projects/{id}/tasks` with `assignee_id` set | The assignee (skipped if assignee == creator) |
| `PATCH /tasks/{id}` that changes `assignee_id` | The new assignee (skipped if new assignee == updater) |
| `POST /tasks/{id}/comments` | Task assignee **plus** every previous commenter, deduped, excluding the commenter |

Behaviour is **graceful**: if `RESEND_API_KEY` is missing, the app logs a one-line info message and continues. Send failures (rate limits, unverified sender domain, …) are caught, logged, and never affect the API response.

> **Note about testing mode.** Resend, by default, only delivers to the email address used to register the Resend account when sending from `onboarding@resend.dev`. To send to every TaskFlow user, verify a custom domain at <https://resend.com/domains> and update `SENDER_EMAIL`.

---

## Environment Variables

`backend/.env`

| Variable | Purpose |
|---|---|
| `MONGO_URL` | MongoDB connection string. |
| `DB_NAME` | Database name. |
| `CORS_ORIGINS` | Comma-separated list of allowed origins for CORS. |
| `JWT_SECRET` | HMAC secret used to sign JWTs. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seeded on startup if missing; password is auto-rehashed if changed. |
| `RESEND_API_KEY` | Resend API key (`re_…`). Optional — emails are skipped if absent. |
| `SENDER_EMAIL` | `From:` address for outgoing email (defaults to `onboarding@resend.dev`). |
| `FRONTEND_URL` | Public URL used to build "Open project" links inside emails. |

`frontend/.env`

| Variable | Purpose |
|---|---|
| `REACT_APP_BACKEND_URL` | Public origin of the FastAPI backend. The frontend calls `${REACT_APP_BACKEND_URL}/api/…`. Vite's `envPrefix` is configured to expose `REACT_APP_*` so the same name works in both CRA-style code and Vite. |

---

## Running Locally

> The platform supervisor manages everything for you, but here is how to do it manually.

```bash
# Backend
cd /app/backend
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8001 --reload

# Frontend
cd /app/frontend
yarn install
yarn start          # equivalent to: vite --host 0.0.0.0 --port 3000
```

Open <http://localhost:3000>. Default seeded admin: **`admin@taskflow.com` / `admin123`** (change in `.env`).

---

## Testing

Backend regression suite is at `/app/backend/tests/backend_test.py` (29 pytest cases covering auth, RBAC, project CRUD, task lifecycle, comments, dashboard, and overdue detection).

Smoke-test the API with curl:

```bash
API="$REACT_APP_BACKEND_URL"

# Login as admin and store cookies
curl -s -c /tmp/c.txt -X POST "$API/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@taskflow.com","password":"admin123"}'

# Use the cookie jar for subsequent calls
curl -s -b /tmp/c.txt "$API/api/dashboard" | jq
```

---

## Roadmap

- **P1** Drag-and-drop between kanban columns
- **P1** Admin panel UI for changing user roles (backend endpoint already exists)
- **P2** Per-user "email notifications" preference
- **P2** File attachments on tasks (object storage)
- **P3** Project archive & owner transfer
- **P3** Activity log per task

---

Built with ☕ and a love for chunky black borders.
