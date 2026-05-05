"""TaskFlow backend regression tests - auth, projects, tasks, comments, dashboard, RBAC."""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://project-hub-604.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@taskflow.com"
ADMIN_PW = "admin123"
MEMBER_EMAIL = "member@taskflow.com"
MEMBER_PW = "member123"


def _auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PW})
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def member_token():
    # Try login; if doesn't exist, register
    r = requests.post(f"{API}/auth/login", json={"email": MEMBER_EMAIL, "password": MEMBER_PW})
    if r.status_code != 200:
        r = requests.post(f"{API}/auth/register", json={"email": MEMBER_EMAIL, "password": MEMBER_PW, "name": "Test Member"})
        assert r.status_code == 200, f"member register failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_user(admin_token):
    r = requests.get(f"{API}/auth/me", headers=_auth_headers(admin_token))
    assert r.status_code == 200
    return r.json()


@pytest.fixture(scope="module")
def member_user(member_token):
    r = requests.get(f"{API}/auth/me", headers=_auth_headers(member_token))
    assert r.status_code == 200
    return r.json()


# ------------- Auth -------------
class TestAuth:
    def test_admin_login(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 20

    def test_me_admin(self, admin_user):
        assert admin_user["email"] == ADMIN_EMAIL
        assert admin_user["role"] == "admin"

    def test_me_member(self, member_user):
        assert member_user["email"] == MEMBER_EMAIL
        assert member_user["role"] == "member"

    def test_me_unauth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_login_bad(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_register_dup(self):
        r = requests.post(f"{API}/auth/register", json={"email": ADMIN_EMAIL, "password": "x" * 6, "name": "x"})
        assert r.status_code == 400


# ------------- Projects + RBAC -------------
class TestProjects:
    def test_create_project_as_admin(self, admin_token):
        r = requests.post(f"{API}/projects", json={"name": f"TEST_Proj_{uuid.uuid4().hex[:6]}", "description": "d"}, headers=_auth_headers(admin_token))
        assert r.status_code == 200
        d = r.json()
        assert d["name"].startswith("TEST_Proj_")
        assert "id" in d and "owner_id" in d
        pytest.admin_project_id = d["id"]

    def test_list_projects_admin(self, admin_token):
        r = requests.get(f"{API}/projects", headers=_auth_headers(admin_token))
        assert r.status_code == 200
        arr = r.json()
        assert isinstance(arr, list)
        assert any(p["id"] == pytest.admin_project_id for p in arr)
        sample = next(p for p in arr if p["id"] == pytest.admin_project_id)
        assert "stats" in sample

    def test_get_project_persisted(self, admin_token):
        r = requests.get(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(admin_token))
        assert r.status_code == 200
        assert "members" in r.json()

    def test_member_cannot_view_others(self, member_token):
        r = requests.get(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(member_token))
        assert r.status_code == 403

    def test_member_list_excludes_others(self, member_token):
        r = requests.get(f"{API}/projects", headers=_auth_headers(member_token))
        assert r.status_code == 200
        assert all(p["id"] != pytest.admin_project_id for p in r.json())

    def test_member_creates_own_project(self, member_token):
        r = requests.post(f"{API}/projects", json={"name": f"TEST_MProj_{uuid.uuid4().hex[:6]}", "description": ""}, headers=_auth_headers(member_token))
        assert r.status_code == 200
        pytest.member_project_id = r.json()["id"]


# ------------- Members -------------
class TestMembers:
    def test_add_member_by_email(self, admin_token, member_user):
        r = requests.post(f"{API}/projects/{pytest.admin_project_id}/members",
                          json={"email": MEMBER_EMAIL}, headers=_auth_headers(admin_token))
        assert r.status_code == 200
        assert r.json()["member"]["id"] == member_user["id"]

    def test_add_nonexistent_email(self, admin_token):
        r = requests.post(f"{API}/projects/{pytest.admin_project_id}/members",
                          json={"email": "nobody_x@x.com"}, headers=_auth_headers(admin_token))
        assert r.status_code == 404

    def test_member_now_can_view(self, member_token):
        r = requests.get(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(member_token))
        assert r.status_code == 200

    def test_cannot_remove_owner(self, admin_token, admin_user):
        r = requests.delete(f"{API}/projects/{pytest.admin_project_id}/members/{admin_user['id']}",
                            headers=_auth_headers(admin_token))
        assert r.status_code == 400


# ------------- Tasks + RBAC -------------
class TestTasks:
    def test_create_task(self, admin_token, member_user):
        r = requests.post(f"{API}/projects/{pytest.admin_project_id}/tasks",
                          json={"title": "TEST_Task_1", "description": "d", "status": "todo",
                                "assignee_id": member_user["id"], "due_date": "2020-01-01"},
                          headers=_auth_headers(admin_token))
        assert r.status_code == 200, r.text
        pytest.task_id = r.json()["id"]

    def test_create_task_invalid_assignee(self, admin_token):
        r = requests.post(f"{API}/projects/{pytest.admin_project_id}/tasks",
                          json={"title": "bad", "assignee_id": "not-a-member"},
                          headers=_auth_headers(admin_token))
        assert r.status_code == 400

    def test_list_tasks(self, admin_token):
        r = requests.get(f"{API}/projects/{pytest.admin_project_id}/tasks", headers=_auth_headers(admin_token))
        assert r.status_code == 200
        assert any(t["id"] == pytest.task_id for t in r.json())

    def test_member_can_update_own_status(self, member_token):
        r = requests.patch(f"{API}/tasks/{pytest.task_id}", json={"status": "in_progress"},
                           headers=_auth_headers(member_token))
        assert r.status_code == 200
        assert r.json()["status"] == "in_progress"

    def test_member_cannot_update_title(self, member_token):
        r = requests.patch(f"{API}/tasks/{pytest.task_id}", json={"title": "hacked"},
                           headers=_auth_headers(member_token))
        # Members can't change title — only status of their tasks. Should reject.
        assert r.status_code == 403

    def test_admin_can_update_title(self, admin_token):
        r = requests.patch(f"{API}/tasks/{pytest.task_id}", json={"title": "TEST_Task_1_upd"},
                           headers=_auth_headers(admin_token))
        assert r.status_code == 200
        assert r.json()["title"] == "TEST_Task_1_upd"


# ------------- Comments -------------
class TestComments:
    def test_create_comment(self, admin_token):
        r = requests.post(f"{API}/tasks/{pytest.task_id}/comments", json={"text": "hello"},
                          headers=_auth_headers(admin_token))
        assert r.status_code == 200
        d = r.json()
        assert d["text"] == "hello"
        assert d["author"]["email"] == ADMIN_EMAIL

    def test_list_comments(self, member_token):
        r = requests.get(f"{API}/tasks/{pytest.task_id}/comments", headers=_auth_headers(member_token))
        assert r.status_code == 200
        arr = r.json()
        assert len(arr) >= 1
        assert "author" in arr[0]


# ------------- Dashboard -------------
class TestDashboard:
    def test_admin_dashboard(self, admin_token):
        r = requests.get(f"{API}/dashboard", headers=_auth_headers(admin_token))
        assert r.status_code == 200
        d = r.json()
        for k in ["stats", "projects_count", "recent_tasks", "my_tasks", "overdue_tasks"]:
            assert k in d
        assert d["stats"]["overdue"] >= 1  # we created task with due_date 2020-01-01

    def test_member_dashboard_my_tasks(self, member_token):
        r = requests.get(f"{API}/dashboard", headers=_auth_headers(member_token))
        assert r.status_code == 200
        d = r.json()
        assert any(t["id"] == pytest.task_id for t in d["my_tasks"])


# ------------- Cleanup + delete RBAC -------------
class TestZCleanup:
    def test_member_cannot_delete_admin_project(self, member_token):
        r = requests.delete(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(member_token))
        assert r.status_code == 403

    def test_admin_delete_project(self, admin_token):
        r = requests.delete(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(admin_token))
        assert r.status_code == 200
        r2 = requests.get(f"{API}/projects/{pytest.admin_project_id}", headers=_auth_headers(admin_token))
        assert r2.status_code == 404

    def test_admin_delete_member_project(self, admin_token):
        r = requests.delete(f"{API}/projects/{pytest.member_project_id}", headers=_auth_headers(admin_token))
        assert r.status_code == 200
