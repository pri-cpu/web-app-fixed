import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { CheckSquare, ArrowRight } from "lucide-react";

const STATUSES = {
  todo: { label: "To do", bg: "bg-white" },
  in_progress: { label: "In progress", bg: "bg-[var(--tf-primary)]" },
  done: { label: "Done", bg: "bg-[var(--tf-secondary)]" },
};

export default function MyTasks() {
  const [data, setData] = useState(null);
  useEffect(() => {
    (async () => {
      const { data } = await api.get("/dashboard");
      setData(data);
    })();
  }, []);

  if (!data) return <div className="p-10 tf-pulse font-bold">Loading…</div>;

  const tasks = data.my_tasks || [];

  return (
    <div className="p-6 sm:p-10 max-w-5xl mx-auto">
      <header className="mb-8">
        <div className="nb-badge bg-[var(--tf-accent1)] mb-3">Focus</div>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tighter" style={{ fontFamily: "Outfit" }}>
          My tasks
        </h1>
        <p className="text-sm text-[var(--tf-muted)] mt-2">Everything assigned to you across all projects.</p>
      </header>

      {tasks.length === 0 ? (
        <div className="nb-card p-10 text-center">
          <CheckSquare size={40} className="mx-auto mb-3" />
          <h3 className="text-xl font-extrabold" style={{ fontFamily: "Outfit" }}>Nothing on your plate</h3>
          <p className="text-sm text-[var(--tf-muted)]">No tasks assigned to you yet.</p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="my-tasks-list">
          {tasks.map((t) => {
            const overdue = t.due_date && t.status !== "done" && t.due_date < new Date().toISOString().slice(0, 10);
            const s = STATUSES[t.status];
            return (
              <Link
                key={t.id}
                to={`/projects/${t.project_id}`}
                className="nb-card nb-card-hover p-4 flex items-center justify-between gap-3"
                data-testid={`my-task-${t.id}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`nb-badge ${s.bg}`}>{s.label}</span>
                    {overdue && <span className="nb-badge bg-[var(--tf-danger)] text-white">Overdue</span>}
                  </div>
                  <div className="font-extrabold truncate" style={{ fontFamily: "Outfit" }}>{t.title}</div>
                  <div className="text-xs text-[var(--tf-muted)] truncate">
                    {t.project_name} {t.due_date ? `· Due ${t.due_date}` : ""}
                  </div>
                </div>
                <ArrowRight size={18} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
