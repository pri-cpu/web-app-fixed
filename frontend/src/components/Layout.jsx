import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, FolderKanban, CheckSquare, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard" },
  { to: "/projects", label: "Projects", icon: FolderKanban, testid: "nav-projects" },
  { to: "/my-tasks", label: "My Tasks", icon: CheckSquare, testid: "nav-my-tasks" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen flex bg-[var(--tf-bg)]">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r-2 border-black bg-[var(--tf-bg)] flex flex-col" data-testid="sidebar">
        <div className="h-16 px-5 flex items-center border-b-2 border-black">
          <div className="w-9 h-9 bg-[var(--tf-primary)] border-2 border-black grid place-items-center mr-3">
            <span className="font-black text-lg">T</span>
          </div>
          <div className="font-black text-xl tracking-tight" style={{ fontFamily: "Outfit" }}>
            TaskFlow
          </div>
        </div>

        <nav className="p-4 flex-1 space-y-2">
          {navItems.map(({ to, label, icon: Icon, testid }) => (
            <NavLink
              key={to}
              to={to}
              data-testid={testid}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 border-2 ${
                  isActive
                    ? "bg-[var(--tf-primary)] border-black shadow-[3px_3px_0_0_rgba(0,0,0,1)]"
                    : "border-transparent hover:border-black hover:bg-white"
                } font-semibold transition-all`
              }
            >
              <Icon size={18} strokeWidth={2.5} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t-2 border-black">
          <div className="nb-card p-3 mb-3" data-testid="sidebar-user">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 border-2 border-black bg-[var(--tf-accent1)] grid place-items-center">
                <UserRound size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate" data-testid="sidebar-user-name">{user?.name}</div>
                <div className="text-[10px] text-[var(--tf-muted)] truncate">{user?.email}</div>
              </div>
              <span
                className={`nb-badge ${user?.role === "admin" ? "bg-[var(--tf-secondary)]" : "bg-[var(--tf-accent1)]"}`}
                data-testid="sidebar-role-badge"
              >
                {user?.role === "admin" ? <ShieldCheck size={10} /> : null}
                {user?.role}
              </span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="nb-btn nb-btn-white w-full justify-center"
            data-testid="logout-button"
          >
            <LogOut size={16} /> Log out
          </button>
        </div>
      </aside>

      {/* Main area */}
      <main className="flex-1 min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
