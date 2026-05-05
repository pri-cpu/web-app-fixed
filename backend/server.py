from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, BackgroundTasks
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

from email_service import send_email, send_many, render_assignment, render_comment


# ------------------ Setup ------------------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
ACCESS_TTL_MIN = 60 * 24  # 1 day
REFRESH_TTL_DAYS = 7

app = FastAPI(title="TaskFlow API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
log = logging.getLogger("taskflow")


# ------------------ Helpers ------------------
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_pw(pw: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), h.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str, kind: str = "access") -> str:
    now = datetime.now(timezone.utc)
    exp = now + (timedelta(minutes=ACCESS_TTL_MIN) if kind == "access" else timedelta(days=REFRESH_TTL_DAYS))
    return jwt.encode({"sub": user_id, "type": kind, "exp": exp}, JWT_SECRET, algorithm=JWT_ALGO)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def public_user(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u["email"],
        "name": u["name"],
        "role": u["role"],
        "created_at": u.get("created_at"),
    }


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin privilege required")
    return user


def set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    response.set_cookie("access_token", access, httponly=True, secure=False, samesite="lax",
                        max_age=ACCESS_TTL_MIN * 60, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=False, samesite="lax",
                        max_age=REFRESH_TTL_DAYS * 86400, path="/")


# ------------------ Models ------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)


class MemberAddIn(BaseModel):
    email: EmailStr


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    status: Literal["todo", "in_progress", "done"] = "todo"
    assignee_id: Optional[str] = None
    due_date: Optional[str] = None  # ISO date string


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    status: Optional[Literal["todo", "in_progress", "done"]] = None
    assignee_id: Optional[str] = None
    due_date: Optional[str] = None


class CommentIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


# ------------------ Auth ------------------
@api.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    # First registered user becomes admin. Otherwise member.
    user_count = await db.users.count_documents({})
    role = "admin" if user_count == 0 else "member"
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": body.name.strip(),
        "password_hash": hash_pw(body.password),
        "role": role,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    access = create_token(user["id"], "access")
    refresh = create_token(user["id"], "refresh")
    set_auth_cookies(response, access, refresh)
    return {"user": public_user(user), "access_token": access}


@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user or not verify_pw(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    access = create_token(user["id"], "access")
    refresh = create_token(user["id"], "refresh")
    set_auth_cookies(response, access, refresh)
    return {"user": public_user(user), "access_token": access}


@api.post("/auth/logout")
async def logout(response: Response, _: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


# ------------------ Users (for assignee selection) ------------------
@api.get("/users")
async def list_users(_: dict = Depends(get_current_user)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return [public_user(u) for u in users]


# ------------------ Projects ------------------
async def project_or_404(project_id: str) -> dict:
    p = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


def can_view_project(user: dict, project: dict) -> bool:
    if user["role"] == "admin":
        return True
    return user["id"] in project.get("member_ids", []) or project.get("owner_id") == user["id"]


def can_manage_project(user: dict, project: dict) -> bool:
    # Admin or owner of project
    return user["role"] == "admin" or project.get("owner_id") == user["id"]


@api.post("/projects")
async def create_project(body: ProjectIn, user: dict = Depends(get_current_user)):
    proj = {
        "id": str(uuid.uuid4()),
        "name": body.name.strip(),
        "description": body.description.strip(),
        "owner_id": user["id"],
        "member_ids": [user["id"]],
        "created_at": now_iso(),
    }
    await db.projects.insert_one(proj)
    proj.pop("_id", None)
    return proj


@api.get("/projects")
async def list_projects(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"$or": [{"owner_id": user["id"]}, {"member_ids": user["id"]}]}
    projects = await db.projects.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    project_ids = [p["id"] for p in projects]

    # Single query for all tasks across these projects (avoids N+1)
    tasks = await db.tasks.find({"project_id": {"$in": project_ids}}, {"_id": 0}).to_list(10000)
    today = datetime.now(timezone.utc).date().isoformat()
    by_project: dict[str, dict] = {pid: {"total": 0, "todo": 0, "in_progress": 0, "done": 0, "overdue": 0} for pid in project_ids}
    for t in tasks:
        c = by_project.get(t["project_id"])
        if c is None:
            continue
        c["total"] += 1
        c[t["status"]] = c.get(t["status"], 0) + 1
        if t.get("due_date") and t["status"] != "done" and t["due_date"] < today:
            c["overdue"] += 1
    for p in projects:
        p["stats"] = by_project.get(p["id"], {"total": 0, "todo": 0, "in_progress": 0, "done": 0, "overdue": 0})
    return projects


@api.get("/projects/{project_id}")
async def get_project(project_id: str, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_view_project(user, p):
        raise HTTPException(status_code=403, detail="Access denied")
    # Add member details
    members = await db.users.find({"id": {"$in": p.get("member_ids", [])}}, {"_id": 0, "password_hash": 0}).to_list(500)
    p["members"] = [public_user(m) for m in members]
    return p


@api.delete("/projects/{project_id}")
async def delete_project(project_id: str, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_manage_project(user, p):
        raise HTTPException(status_code=403, detail="Only admin or project owner can delete")
    await db.tasks.delete_many({"project_id": project_id})
    await db.comments.delete_many({"project_id": project_id})
    await db.projects.delete_one({"id": project_id})
    return {"ok": True}


@api.post("/projects/{project_id}/members")
async def add_member(project_id: str, body: MemberAddIn, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_manage_project(user, p):
        raise HTTPException(status_code=403, detail="Only admin or project owner can add members")
    member = await db.users.find_one({"email": body.email.lower().strip()}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="User with that email not found. Ask them to sign up first.")
    if member["id"] in p.get("member_ids", []):
        raise HTTPException(status_code=400, detail="User is already a member")
    await db.projects.update_one({"id": project_id}, {"$addToSet": {"member_ids": member["id"]}})
    return {"ok": True, "member": public_user(member)}


@api.delete("/projects/{project_id}/members/{member_id}")
async def remove_member(project_id: str, member_id: str, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_manage_project(user, p):
        raise HTTPException(status_code=403, detail="Only admin or project owner can remove members")
    if member_id == p.get("owner_id"):
        raise HTTPException(status_code=400, detail="Cannot remove project owner")
    await db.projects.update_one({"id": project_id}, {"$pull": {"member_ids": member_id}})
    return {"ok": True}


# ------------------ Tasks ------------------
@api.post("/projects/{project_id}/tasks")
async def create_task(project_id: str, body: TaskIn, background: BackgroundTasks, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_view_project(user, p):
        raise HTTPException(status_code=403, detail="Access denied")
    if body.assignee_id and body.assignee_id not in p.get("member_ids", []):
        raise HTTPException(status_code=400, detail="Assignee must be a project member")
    task = {
        "id": str(uuid.uuid4()),
        "project_id": project_id,
        "title": body.title.strip(),
        "description": body.description.strip(),
        "status": body.status,
        "assignee_id": body.assignee_id,
        "due_date": body.due_date,
        "created_by": user["id"],
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.tasks.insert_one(task)
    task.pop("_id", None)

    # Notify assignee (not the creator themselves)
    if task["assignee_id"] and task["assignee_id"] != user["id"]:
        assignee = await db.users.find_one({"id": task["assignee_id"]}, {"_id": 0})
        if assignee:
            html = render_assignment(
                assignee_name=assignee["name"],
                assigner_name=user["name"],
                task_title=task["title"],
                project_name=p["name"],
                project_id=project_id,
                due_date=task.get("due_date"),
            )
            background.add_task(send_email, assignee["email"], f"New task: {task['title']}", html)
    return task


@api.get("/projects/{project_id}/tasks")
async def list_tasks(project_id: str, user: dict = Depends(get_current_user)):
    p = await project_or_404(project_id)
    if not can_view_project(user, p):
        raise HTTPException(status_code=403, detail="Access denied")
    tasks = await db.tasks.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return tasks


@api.patch("/tasks/{task_id}")
async def update_task(task_id: str, body: TaskUpdate, background: BackgroundTasks, user: dict = Depends(get_current_user)):
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    p = await project_or_404(task["project_id"])
    is_admin_or_owner = can_manage_project(user, p)
    is_assignee = task.get("assignee_id") == user["id"]
    is_member = user["id"] in p.get("member_ids", [])
    if not (is_admin_or_owner or is_member):
        raise HTTPException(status_code=403, detail="Access denied")

    updates = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None or k in {"assignee_id", "due_date", "description"}}
    # Only admin/owner can change assignee/title/delete
    if not is_admin_or_owner:
        # Members can only change status of their assigned tasks
        allowed = {"status"}
        updates = {k: v for k, v in updates.items() if k in allowed}
        if not is_assignee and "status" in updates:
            raise HTTPException(status_code=403, detail="You can only update tasks assigned to you")
        if not updates:
            raise HTTPException(status_code=403, detail="No permitted fields to update")

    if "assignee_id" in updates and updates["assignee_id"] and updates["assignee_id"] not in p.get("member_ids", []):
        raise HTTPException(status_code=400, detail="Assignee must be a project member")

    old_assignee = task.get("assignee_id")
    updates["updated_at"] = now_iso()
    await db.tasks.update_one({"id": task_id}, {"$set": updates})
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})

    new_assignee = task.get("assignee_id")
    if "assignee_id" in updates and new_assignee and new_assignee != old_assignee and new_assignee != user["id"]:
        assignee = await db.users.find_one({"id": new_assignee}, {"_id": 0})
        if assignee:
            html = render_assignment(
                assignee_name=assignee["name"],
                assigner_name=user["name"],
                task_title=task["title"],
                project_name=p["name"],
                project_id=p["id"],
                due_date=task.get("due_date"),
            )
            background.add_task(send_email, assignee["email"], f"New task: {task['title']}", html)
    return task


@api.delete("/tasks/{task_id}")
async def delete_task(task_id: str, user: dict = Depends(get_current_user)):
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    p = await project_or_404(task["project_id"])
    if not can_manage_project(user, p):
        raise HTTPException(status_code=403, detail="Only admin or project owner can delete tasks")
    await db.tasks.delete_one({"id": task_id})
    await db.comments.delete_many({"task_id": task_id})
    return {"ok": True}


# ------------------ Comments ------------------
@api.get("/tasks/{task_id}/comments")
async def list_comments(task_id: str, user: dict = Depends(get_current_user)):
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    p = await project_or_404(task["project_id"])
    if not can_view_project(user, p):
        raise HTTPException(status_code=403, detail="Access denied")
    comments = await db.comments.find({"task_id": task_id}, {"_id": 0}).sort("created_at", 1).to_list(2000)
    # Attach author info
    author_ids = list({c["author_id"] for c in comments})
    authors = await db.users.find({"id": {"$in": author_ids}}, {"_id": 0, "password_hash": 0}).to_list(500)
    author_map = {a["id"]: public_user(a) for a in authors}
    for c in comments:
        c["author"] = author_map.get(c["author_id"])
    return comments


@api.post("/tasks/{task_id}/comments")
async def add_comment(task_id: str, body: CommentIn, background: BackgroundTasks, user: dict = Depends(get_current_user)):
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    p = await project_or_404(task["project_id"])
    if not can_view_project(user, p):
        raise HTTPException(status_code=403, detail="Access denied")
    comment = {
        "id": str(uuid.uuid4()),
        "task_id": task_id,
        "project_id": p["id"],
        "author_id": user["id"],
        "text": body.text.strip(),
        "created_at": now_iso(),
    }
    await db.comments.insert_one(comment)
    comment.pop("_id", None)
    comment["author"] = public_user(user)

    # Notify: assignee + prior commenters (excluding the commenter themselves)
    recipient_ids: set[str] = set()
    if task.get("assignee_id") and task["assignee_id"] != user["id"]:
        recipient_ids.add(task["assignee_id"])
    prior = await db.comments.find(
        {"task_id": task_id, "author_id": {"$ne": user["id"], "$nin": [comment["id"]]}},
        {"_id": 0, "author_id": 1},
    ).to_list(500)
    for c in prior:
        if c["author_id"] != user["id"]:
            recipient_ids.add(c["author_id"])

    if recipient_ids:
        users = await db.users.find({"id": {"$in": list(recipient_ids)}}, {"_id": 0}).to_list(500)
        subject = f"New comment on \"{task['title']}\""
        for u in users:
            html = render_comment(
                recipient_name=u["name"],
                commenter_name=user["name"],
                task_title=task["title"],
                project_name=p["name"],
                project_id=p["id"],
                text=body.text,
            )
            background.add_task(send_email, u["email"], subject, html)

    return comment


# ------------------ Dashboard ------------------
@api.get("/dashboard")
async def dashboard(user: dict = Depends(get_current_user)):
    # Projects scope
    if user["role"] == "admin":
        proj_q = {}
    else:
        proj_q = {"$or": [{"owner_id": user["id"]}, {"member_ids": user["id"]}]}
    projects = await db.projects.find(proj_q, {"_id": 0}).to_list(1000)
    project_ids = [p["id"] for p in projects]

    task_q = {"project_id": {"$in": project_ids}}
    tasks = await db.tasks.find(task_q, {"_id": 0}).sort("updated_at", -1).to_list(5000)

    today = datetime.now(timezone.utc).date().isoformat()
    stats = {"total": 0, "todo": 0, "in_progress": 0, "done": 0, "overdue": 0, "my_tasks": 0}
    for t in tasks:
        stats["total"] += 1
        stats[t["status"]] = stats.get(t["status"], 0) + 1
        if t.get("due_date") and t["status"] != "done" and t["due_date"] < today:
            stats["overdue"] += 1
        if t.get("assignee_id") == user["id"]:
            stats["my_tasks"] += 1

    recent = tasks[:8]
    # Attach project name
    pmap = {p["id"]: p["name"] for p in projects}
    for t in recent:
        t["project_name"] = pmap.get(t["project_id"], "")

    my_tasks = [t for t in tasks if t.get("assignee_id") == user["id"]][:10]
    for t in my_tasks:
        t["project_name"] = pmap.get(t["project_id"], "")

    overdue = [t for t in tasks if t.get("due_date") and t["status"] != "done" and t["due_date"] < today][:10]
    for t in overdue:
        t["project_name"] = pmap.get(t["project_id"], "")

    return {
        "stats": stats,
        "projects_count": len(projects),
        "recent_tasks": recent,
        "my_tasks": my_tasks,
        "overdue_tasks": overdue,
    }


# ------------------ Admin Promote (admin only) ------------------
@api.post("/admin/users/{user_id}/role")
async def change_role(user_id: str, role: str, _: dict = Depends(require_admin)):
    if role not in {"admin", "member"}:
        raise HTTPException(status_code=400, detail="Invalid role")
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one({"id": user_id}, {"$set": {"role": role}})
    return {"ok": True}


@api.get("/")
async def root():
    return {"service": "TaskFlow API", "status": "ok"}


# ------------------ Startup ------------------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.projects.create_index("owner_id")
    await db.projects.create_index("member_ids")
    await db.tasks.create_index("project_id")
    await db.tasks.create_index("assignee_id")
    await db.comments.create_index("task_id")

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@taskflow.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Admin",
            "password_hash": hash_pw(admin_password),
            "role": "admin",
            "created_at": now_iso(),
        })
        log.info("Seeded admin user %s", admin_email)
    elif not verify_pw(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_pw(admin_password)}})


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
