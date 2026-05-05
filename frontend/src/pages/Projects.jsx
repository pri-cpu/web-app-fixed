import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { Plus, Users, FolderKanban, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../contexts/AuthContext";

const COLORS = ["bg-[var(--tf-secondary)]", "bg-[var(--tf-accent1)]", "bg-[var(--tf-accent2)]", "bg-[var(--tf-primary)]"];

function colorForId(id) {
  let h = 0;
  for (const c of id) h = (h + c.charCodeAt(0)) % 997;
  return COLORS[h % COLORS.length];
}

function CreateProjectDialog({ open, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post("/projects", { name, description });
      toast.success("Project created");
      onCreated(data);
      setName("");
      setDescription("");
      onClose();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 z-50 grid place-items-center p-4" data-testid="create-project-dialog">
      <div className="nb-card p-6 w-full max-w-lg bg-white">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>New project</h2>
          <button onClick={onClose} data-testid="close-project-dialog"><X /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase mb-1">Name</label>
            <input
              className="nb-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Website redesign"
              data-testid="project-name-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase mb-1">Description</label>
            <textarea
              className="nb-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this project about?"
              data-testid="project-description-input"
            />
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" className="nb-btn nb-btn-white" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={loading} className="nb-btn" data-testid="submit-project-button">
              {loading ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Projects() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(false);

  async function load() {
    const { data } = await api.get("/projects");
    setProjects(data);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function onDelete(id) {
    if (!confirm("Delete this project and all its tasks?")) return;
    try {
      await api.delete(`/projects/${id}`);
      toast.success("Project deleted");
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  }

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <div className="nb-badge bg-[var(--tf-secondary)] mb-3">Workspace</div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tighter" style={{ fontFamily: "Outfit" }}>
            Projects
          </h1>
          <p className="text-sm text-[var(--tf-muted)] mt-2">
            All projects where you are an owner or a member.
          </p>
        </div>
        <button className="nb-btn nb-btn-mint" onClick={() => setDialog(true)} data-testid="new-project-button">
          <Plus size={16} /> New project
        </button>
      </header>

      {loading ? (
        <div className="tf-pulse font-bold">Loading…</div>
      ) : projects.length === 0 ? (
        <div className="nb-card p-10 text-center" data-testid="projects-empty">
          <FolderKanban size={40} className="mx-auto mb-3" />
          <h3 className="text-xl font-extrabold mb-1" style={{ fontFamily: "Outfit" }}>No projects yet</h3>
          <p className="text-sm text-[var(--tf-muted)] mb-4">Create your first project to start tracking tasks.</p>
          <button className="nb-btn" onClick={() => setDialog(true)}>
            <Plus size={16} /> Create project
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="projects-grid">
          {projects.map((p) => (
            <div key={p.id} className="nb-card nb-card-hover" data-testid={`project-card-${p.id}`}>
              <div className={`${colorForId(p.id)} border-b-2 border-black p-4 flex items-center justify-between`}>
                <span className="nb-badge bg-white">
                  {p.owner_id === user?.id ? "Owner" : "Member"}
                </span>
                <span className="nb-badge bg-black text-white">{p.stats?.total ?? 0} tasks</span>
              </div>
              <div className="p-5">
                <Link to={`/projects/${p.id}`} className="block">
                  <h3 className="text-xl font-extrabold mb-1 truncate" style={{ fontFamily: "Outfit" }}>{p.name}</h3>
                  <p className="text-sm text-[var(--tf-muted)] line-clamp-2 min-h-[2.5rem]">
                    {p.description || "No description"}
                  </p>
                </Link>
                <div className="flex flex-wrap gap-2 mt-4">
                  <span className="nb-badge bg-white">{p.stats?.todo ?? 0} todo</span>
                  <span className="nb-badge bg-[var(--tf-primary)]">{p.stats?.in_progress ?? 0} doing</span>
                  <span className="nb-badge bg-[var(--tf-secondary)]">{p.stats?.done ?? 0} done</span>
                  {(p.stats?.overdue ?? 0) > 0 && (
                    <span className="nb-badge bg-[var(--tf-danger)] text-white">{p.stats.overdue} overdue</span>
                  )}
                </div>
                <div className="flex items-center justify-between mt-5 pt-4 border-t-2 border-dashed border-black/20">
                  <div className="flex items-center gap-1 text-xs font-semibold">
                    <Users size={14} /> {p.member_ids?.length ?? 1}
                  </div>
                  <div className="flex gap-2">
                    <Link to={`/projects/${p.id}`} className="nb-btn nb-btn-white text-xs py-1.5 px-3" data-testid={`open-project-${p.id}`}>
                      Open
                    </Link>
                    {(user?.role === "admin" || user?.id === p.owner_id) && (
                      <button
                        onClick={() => onDelete(p.id)}
                        className="nb-btn nb-btn-danger text-xs py-1.5 px-3"
                        data-testid={`delete-project-${p.id}`}
                        title="Delete project"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateProjectDialog
        open={dialog}
        onClose={() => setDialog(false)}
        onCreated={(p) =>
          setProjects((prev) =>
            prev.some((x) => x.id === p.id)
              ? prev
              : [{ ...p, stats: { total: 0, todo: 0, in_progress: 0, done: 0, overdue: 0 } }, ...prev]
          )
        }
      />
    </div>
  );
}
