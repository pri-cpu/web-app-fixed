import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { Layers, CircleDashed, Clock, CheckCircle2, AlertTriangle, FolderKanban, ArrowRight } from "lucide-react";

const STATUS_META = {
  todo: { label: "To do", color: "bg-white", icon: CircleDashed },
  in_progress: { label: "In progress", color: "bg-[var(--tf-primary)]", icon: Clock },
  done: { label: "Done", color: "bg-[var(--tf-secondary)]", icon: CheckCircle2 },
};

function StatCard({ label, value, color, icon: Icon, testid, style }) {
  return (
    <div className={`nb-card nb-card-hover p-6 ${color || ""}`} style={style} data-testid={testid}>
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold uppercase tracking-widest">{label}</div>
        <Icon size={18} strokeWidth={2.5} />
      </div>
      <div className="mt-4 text-5xl font-black" style={{ fontFamily: "Outfit" }}>
        {value}
      </div>
    </div>
  );
}

function TaskRow({ t }) {
  const s = STATUS_META[t.status] || STATUS_META.todo;
  const overdue = t.due_date && t.status !== "done" && t.due_date < new Date().toISOString().slice(0, 10);
  return (
    <Link
      to={`/projects/${t.project_id}`}
      className="block nb-card nb-card-hover p-4"
      data-testid={`task-row-${t.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`nb-badge ${s.color}`}>{s.label}</span>
            {overdue && <span className="nb-badge bg-[var(--tf-danger)] text-white">Overdue</span>}
          </div>
          <div className="font-bold truncate" style={{ fontFamily: "Outfit" }}>{t.title}</div>
          <div className="text-xs text-[var(--tf-muted)] mt-1 truncate">
            {t.project_name} {t.due_date ? `· Due ${t.due_date}` : ""}
          </div>
        </div>
        <ArrowRight size={18} className="shrink-0" />
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      const { data } = await api.get("/dashboard");
      setData(data);
    })();
  }, []);

  if (!data) {
    return (
      <div className="p-10">
        <div className="tf-pulse font-bold">Loading dashboard…</div>
      </div>
    );
  }

  const { stats, recent_tasks, my_tasks, overdue_tasks, projects_count } = data;

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="nb-badge bg-[var(--tf-accent2)] mb-3">Dashboard</div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tighter" style={{ fontFamily: "Outfit" }}>
            Hey, {user?.name?.split(" ")[0] || "there"}.
          </h1>
          <p className="text-sm text-[var(--tf-muted)] mt-2">
            Here is a snapshot of your projects and tasks.
          </p>
        </div>
        <Link to="/projects" className="nb-btn" data-testid="dashboard-go-projects">
          <FolderKanban size={16} /> View projects
        </Link>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-5 mb-10" data-testid="stats-grid">
        <StatCard label="Projects" value={projects_count} color="bg-white" icon={FolderKanban} testid="stat-projects" />
        <StatCard label="Total tasks" value={stats.total} color="bg-white" icon={Layers} testid="stat-total" />
        <StatCard label="To do" value={stats.todo} color="bg-white" icon={CircleDashed} testid="stat-todo" />
        <StatCard label="In progress" value={stats.in_progress} color="bg-[var(--tf-primary)]" icon={Clock} testid="stat-in_progress" />
        <StatCard label="Done" value={stats.done} color="bg-[var(--tf-secondary)]" icon={CheckCircle2} testid="stat-done" />
        <StatCard label="Overdue" value={stats.overdue} color="text-white" style={{ backgroundColor: "var(--tf-danger)" }} icon={AlertTriangle} testid="stat-overdue" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="nb-card p-6" data-testid="my-tasks-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>
              My tasks
            </h2>
            <span className="nb-badge bg-[var(--tf-accent1)]">{my_tasks.length}</span>
          </div>
          <div className="space-y-3">
            {my_tasks.length === 0 ? (
              <div className="text-sm text-[var(--tf-muted)] py-8 text-center">
                No tasks assigned to you yet.
              </div>
            ) : (
              my_tasks.map((t) => <TaskRow key={t.id} t={t} />)
            )}
          </div>
        </section>

        <section className="nb-card p-6" data-testid="overdue-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>
              Overdue
            </h2>
            <span className="nb-badge bg-[var(--tf-danger)] text-white">{overdue_tasks.length}</span>
          </div>
          <div className="space-y-3">
            {overdue_tasks.length === 0 ? (
              <div className="text-sm text-[var(--tf-muted)] py-8 text-center">
                Nothing overdue. Keep it up!
              </div>
            ) : (
              overdue_tasks.map((t) => <TaskRow key={t.id} t={t} />)
            )}
          </div>
        </section>
      </div>

      <section className="nb-card p-6 mt-6" data-testid="recent-card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>
            Recent activity
          </h2>
          <span className="nb-badge bg-white">{recent_tasks.length}</span>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          {recent_tasks.length === 0 ? (
            <div className="text-sm text-[var(--tf-muted)] py-8 text-center col-span-2">
              No recent activity yet.
            </div>
          ) : (
            recent_tasks.map((t) => <TaskRow key={t.id} t={t} />)
          )}
        </div>
      </section>
    </div>
  );
}
