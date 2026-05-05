import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";
import { Plus, Users, CheckSquare, Trash2, X, UserPlus, ShieldCheck, UserRound, ArrowLeft, MessageSquare, Calendar as CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Calendar } from "../components/ui/calendar";

const STATUSES = [
  { key: "todo", label: "To do", bg: "bg-white" },
  { key: "in_progress", label: "In progress", bg: "bg-[var(--tf-primary)]" },
  { key: "done", label: "Done", bg: "bg-[var(--tf-secondary)]" },
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function toISODate(d) {
  if (!d) return "";
  return format(d, "yyyy-MM-dd");
}

function fromISODate(s) {
  if (!s) return undefined;
  try { return parseISO(s); } catch { return undefined; }
}

function NBSelectTrigger({ testid, children, ...props }) {
  return (
    <SelectTrigger
      data-testid={testid}
      className="nb-input h-auto py-2.5 rounded-none border-2 border-black font-medium shadow-none focus:ring-0 focus:shadow-[4px_4px_0_0_rgba(0,0,0,1)]"
      {...props}
    >
      {children}
    </SelectTrigger>
  );
}

function NBDatePicker({ value, onChange, disabled, testid }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-testid={testid}
          className="nb-input h-auto py-2.5 flex items-center justify-between text-left gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className={value ? "" : "text-gray-500"}>
            {value || "Pick a date"}
          </span>
          <CalendarIcon size={16} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0 rounded-none border-2 border-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] bg-white" align="start">
        <Calendar
          mode="single"
          selected={fromISODate(value)}
          onSelect={(d) => { onChange(toISODate(d)); setOpen(false); }}
          initialFocus
        />
        <div className="p-2 border-t-2 border-black flex justify-between">
          <button
            type="button"
            className="text-xs font-bold uppercase underline"
            onClick={() => { onChange(""); setOpen(false); }}
            data-testid={testid ? `${testid}-clear` : undefined}
          >
            Clear
          </button>
          <button
            type="button"
            className="text-xs font-bold uppercase underline"
            onClick={() => setOpen(false)}
          >
            Close
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function TaskCard({ task, project, canManage, user, onOpen, onDelete }) {
  const overdue = task.due_date && task.status !== "done" && task.due_date < todayISO();
  const assignee = project.members?.find((m) => m.id === task.assignee_id);
  return (
    <div
      className="nb-card p-3 cursor-pointer hover:-translate-x-1 hover:-translate-y-1 transition-transform"
      onClick={() => onOpen(task)}
      data-testid={`task-card-${task.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-bold text-sm" style={{ fontFamily: "Outfit" }}>{task.title}</div>
        {(canManage || task.created_by === user.id) && (
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(task); }}
            className="text-black/60 hover:text-[var(--tf-danger)]"
            data-testid={`task-delete-${task.id}`}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {task.description && (
        <div className="text-xs text-[var(--tf-muted)] mt-1 line-clamp-2">{task.description}</div>
      )}
      <div className="flex items-center justify-between mt-3">
        <div className="flex items-center gap-1">
          {task.due_date && (
            <span className={`nb-badge ${overdue ? "bg-[var(--tf-danger)] text-white" : "bg-white"}`}>
              {task.due_date}
            </span>
          )}
        </div>
        {assignee && (
          <div className="w-6 h-6 border-2 border-black bg-[var(--tf-accent1)] grid place-items-center text-[10px] font-bold" title={assignee.name}>
            {assignee.name[0]?.toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
}

function CreateTaskDialog({ open, onClose, project, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("__unassigned__");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState("todo");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const body = {
        title,
        description,
        status,
        assignee_id: assigneeId === "__unassigned__" ? null : assigneeId,
        due_date: dueDate || null,
      };
      const { data } = await api.post(`/projects/${project.id}/tasks`, body);
      toast.success("Task created");
      onCreated(data);
      setTitle(""); setDescription(""); setAssigneeId("__unassigned__"); setDueDate(""); setStatus("todo");
      onClose();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" data-testid="create-task-dialog">
      <div className="nb-card p-6 w-full max-w-lg bg-white">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>New task</h2>
          <button onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            className="nb-input"
            required
            placeholder="Task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-testid="task-title-input"
          />
          <textarea
            className="nb-input"
            rows={3}
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            data-testid="task-description-input"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">Status</label>
              <Select value={status} onValueChange={setStatus}>
                <NBSelectTrigger testid="task-status-select">
                  <SelectValue />
                </NBSelectTrigger>
                <SelectContent className="rounded-none border-2 border-black">
                  {STATUSES.map((s) => (
                    <SelectItem key={s.key} value={s.key} data-testid={`task-status-opt-${s.key}`}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">Due date</label>
              <NBDatePicker value={dueDate} onChange={setDueDate} testid="task-due-input" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase mb-1">Assignee</label>
            <Select value={assigneeId} onValueChange={setAssigneeId}>
              <NBSelectTrigger testid="task-assignee-select">
                <SelectValue />
              </NBSelectTrigger>
              <SelectContent className="rounded-none border-2 border-black">
                <SelectItem value="__unassigned__">Unassigned</SelectItem>
                {project.members?.map((m) => (
                  <SelectItem key={m.id} value={m.id} data-testid={`task-assignee-opt-${m.id}`}>
                    {m.name} ({m.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="nb-btn nb-btn-white" onClick={onClose}>Cancel</button>
            <button type="submit" className="nb-btn nb-btn-mint" disabled={loading} data-testid="submit-task-button">
              {loading ? "Creating…" : "Create task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TaskDrawer({ open, task, project, user, canManage, onClose, onUpdated, onDelete }) {
  const [form, setForm] = useState(task || {});
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    setForm(task || {});
    if (task) {
      (async () => {
        const { data } = await api.get(`/tasks/${task.id}/comments`);
        setComments(data);
      })();
    }
  }, [task]);

  if (!open || !task) return null;

  const isAssignee = task.assignee_id === user.id;
  const canEditFull = canManage;
  const canEditStatus = canEditFull || isAssignee;

  async function saveField(patch) {
    try {
      const { data } = await api.patch(`/tasks/${task.id}`, patch);
      onUpdated(data);
      setForm(data);
      toast.success("Saved");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  }

  async function addComment(e) {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const { data } = await api.post(`/tasks/${task.id}/comments`, { text: newComment });
      setComments((prev) => [...prev, data]);
      setNewComment("");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  }

  const overdue = form.due_date && form.status !== "done" && form.due_date < todayISO();

  return (
    <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} role="dialog" aria-modal="true">
      <aside
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 bottom-0 w-full sm:w-[520px] bg-[var(--tf-bg)] border-l-2 border-black overflow-y-auto"
        data-testid="task-drawer"
      >
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`nb-badge ${STATUSES.find((s) => s.key === form.status)?.bg || "bg-white"}`}>
                {STATUSES.find((s) => s.key === form.status)?.label}
              </span>
              {overdue && <span className="nb-badge bg-[var(--tf-danger)] text-white">Overdue</span>}
            </div>
            <button onClick={onClose} data-testid="close-task-drawer" aria-label="Close"><X /></button>
          </div>

          {canEditFull ? (
            <input
              className="nb-input text-xl font-extrabold mb-4"
              style={{ fontFamily: "Outfit" }}
              value={form.title || ""}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              onBlur={() => form.title && form.title !== task.title && saveField({ title: form.title })}
              data-testid="drawer-title-input"
            />
          ) : (
            <h2 className="text-2xl font-extrabold mb-4" style={{ fontFamily: "Outfit" }}>{form.title}</h2>
          )}

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">Status</label>
              <Select
                value={form.status}
                disabled={!canEditStatus}
                onValueChange={(v) => { setForm({ ...form, status: v }); saveField({ status: v }); }}
              >
                <NBSelectTrigger testid="drawer-status-select">
                  <SelectValue />
                </NBSelectTrigger>
                <SelectContent className="rounded-none border-2 border-black">
                  {STATUSES.map((s) => (
                    <SelectItem key={s.key} value={s.key} data-testid={`drawer-status-opt-${s.key}`}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">Due date</label>
              <NBDatePicker
                value={form.due_date || ""}
                onChange={(v) => { setForm({ ...form, due_date: v || null }); saveField({ due_date: v || null }); }}
                disabled={!canEditFull}
                testid="drawer-due-input"
              />
            </div>
          </div>

          <label className="block text-xs font-bold uppercase mb-1">Assignee</label>
          <div className="mb-4">
            <Select
              value={form.assignee_id || "__unassigned__"}
              disabled={!canEditFull}
              onValueChange={(v) => {
                const val = v === "__unassigned__" ? null : v;
                setForm({ ...form, assignee_id: val });
                saveField({ assignee_id: val });
              }}
            >
              <NBSelectTrigger testid="drawer-assignee-select">
                <SelectValue />
              </NBSelectTrigger>
              <SelectContent className="rounded-none border-2 border-black">
                <SelectItem value="__unassigned__">Unassigned</SelectItem>
                {project.members?.map((m) => (
                  <SelectItem key={m.id} value={m.id} data-testid={`drawer-assignee-opt-${m.id}`}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="block text-xs font-bold uppercase mb-1">Description</label>
          <textarea
            className="nb-input mb-4"
            rows={4}
            value={form.description || ""}
            disabled={!canEditFull}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            onBlur={() => (form.description ?? "") !== (task.description ?? "") && saveField({ description: form.description })}
            data-testid="drawer-description-input"
          />

          {canEditFull && (
            <button
              className="nb-btn nb-btn-danger mb-6"
              onClick={() => { onDelete(task); onClose(); }}
              data-testid="drawer-delete-button"
            >
              <Trash2 size={14} /> Delete task
            </button>
          )}

          <div className="pt-4 border-t-2 border-black/20">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare size={18} />
              <h3 className="font-extrabold text-lg" style={{ fontFamily: "Outfit" }}>Comments</h3>
              <span className="nb-badge bg-white">{comments.length}</span>
            </div>
            <div className="space-y-3 mb-4" data-testid="comments-list">
              {comments.length === 0 && (
                <div className="text-sm text-[var(--tf-muted)]">No comments yet.</div>
              )}
              {comments.map((c) => (
                <div key={c.id} className="nb-card p-3 bg-white" data-testid={`comment-${c.id}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-6 h-6 border-2 border-black bg-[var(--tf-accent2)] grid place-items-center text-[10px] font-bold">
                      {c.author?.name?.[0]?.toUpperCase() || "?"}
                    </div>
                    <span className="font-bold text-sm">{c.author?.name || "Unknown"}</span>
                    <span className="text-xs text-[var(--tf-muted)] ml-auto">
                      {new Date(c.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-sm whitespace-pre-wrap">{c.text}</div>
                </div>
              ))}
            </div>
            <form onSubmit={addComment} className="flex gap-2">
              <input
                className="nb-input"
                placeholder="Write a comment…"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                data-testid="comment-input"
              />
              <button type="submit" className="nb-btn nb-btn-violet" data-testid="comment-submit-button">Post</button>
            </form>
          </div>
        </div>
      </aside>
    </div>
  );
}

function InviteMemberDialog({ open, onClose, projectId, onAdded }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/members`, { email });
      toast.success("Member added");
      onAdded(data.member);
      setEmail("");
      onClose();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" data-testid="invite-member-dialog">
      <div className="nb-card p-6 w-full max-w-md bg-white">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-extrabold" style={{ fontFamily: "Outfit" }}>Add member</h2>
          <button onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            className="nb-input"
            type="email"
            required
            placeholder="teammate@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="invite-email-input"
          />
          <p className="text-xs text-[var(--tf-muted)]">
            The user must already have a TaskFlow account.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="nb-btn nb-btn-white" onClick={onClose}>Cancel</button>
            <button type="submit" className="nb-btn nb-btn-mint" disabled={loading} data-testid="submit-invite-button">
              {loading ? "Adding…" : "Add member"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [tab, setTab] = useState("tasks");
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);

  async function load() {
    try {
      const [p, t] = await Promise.all([
        api.get(`/projects/${id}`),
        api.get(`/projects/${id}/tasks`),
      ]);
      setProject(p.data);
      setTasks(t.data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed to load project");
      navigate("/projects");
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const canManage = useMemo(() => {
    if (!project || !user) return false;
    return user.role === "admin" || project.owner_id === user.id;
  }, [project, user]);

  async function onDeleteTask(task) {
    if (!confirm(`Delete task "${task.title}"?`)) return;
    try {
      await api.delete(`/tasks/${task.id}`);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      toast.success("Task deleted");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  }

  async function onRemoveMember(memberId) {
    if (!confirm("Remove this member from the project?")) return;
    try {
      await api.delete(`/projects/${id}/members/${memberId}`);
      setProject((p) => ({ ...p, member_ids: p.member_ids.filter((m) => m !== memberId), members: p.members.filter((m) => m.id !== memberId) }));
      toast.success("Member removed");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  }

  if (!project) {
    return <div className="p-10 tf-pulse font-bold">Loading project…</div>;
  }

  const columns = STATUSES.map((s) => ({
    ...s,
    tasks: tasks.filter((t) => t.status === s.key),
  }));

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto">
      <Link to="/projects" className="inline-flex items-center gap-2 text-xs font-bold uppercase mb-4" data-testid="back-to-projects">
        <ArrowLeft size={14} /> Projects
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="nb-badge bg-[var(--tf-accent2)]">Project</span>
            {project.owner_id === user?.id && <span className="nb-badge bg-[var(--tf-secondary)]">Owner</span>}
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tighter" style={{ fontFamily: "Outfit" }}>
            {project.name}
          </h1>
          {project.description && (
            <p className="text-sm text-[var(--tf-muted)] mt-2 max-w-2xl">{project.description}</p>
          )}
        </div>
        <div className="flex gap-2">
          {canManage && (
            <button className="nb-btn nb-btn-white" onClick={() => setInviteOpen(true)} data-testid="invite-member-button">
              <UserPlus size={16} /> Add member
            </button>
          )}
          <button className="nb-btn nb-btn-mint" onClick={() => setCreateOpen(true)} data-testid="new-task-button">
            <Plus size={16} /> New task
          </button>
        </div>
      </header>

      <div className="flex gap-2 mb-6 border-b-2 border-black">
        {[
          { k: "tasks", l: "Tasks", icon: CheckSquare },
          { k: "members", l: `Members (${project.members?.length ?? 0})`, icon: Users },
        ].map(({ k, l, icon: Icon }) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 -mb-0.5 border-2 border-b-0 font-bold uppercase tracking-wider text-xs flex items-center gap-2 ${
              tab === k ? "bg-[var(--tf-primary)] border-black" : "bg-transparent border-transparent hover:bg-white"
            }`}
            data-testid={`tab-${k}`}
          >
            <Icon size={14} /> {l}
          </button>
        ))}
      </div>

      {tab === "tasks" ? (
        tasks.length === 0 ? (
          <div className="nb-card p-10 text-center" data-testid="tasks-empty">
            <CheckSquare size={40} className="mx-auto mb-3" />
            <h3 className="text-xl font-extrabold mb-1" style={{ fontFamily: "Outfit" }}>No tasks yet</h3>
            <p className="text-sm text-[var(--tf-muted)] mb-4">Create your first task to get moving.</p>
            <button className="nb-btn" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Create task
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-5" data-testid="kanban">
            {columns.map((col) => (
              <div key={col.key} className="kanban-col p-4 flex flex-col gap-3" data-testid={`kanban-col-${col.key}`}>
                <div className={`flex items-center justify-between p-2 border-2 border-black ${col.bg}`}>
                  <span className="font-extrabold uppercase text-xs tracking-wider" style={{ fontFamily: "Outfit" }}>{col.label}</span>
                  <span className="nb-badge bg-white">{col.tasks.length}</span>
                </div>
                {col.tasks.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    project={project}
                    canManage={canManage}
                    user={user}
                    onOpen={setSelectedTask}
                    onDelete={onDeleteTask}
                  />
                ))}
                {col.tasks.length === 0 && (
                  <div className="text-xs text-[var(--tf-muted)] italic p-3 text-center">Drop tasks here</div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="nb-card p-6" data-testid="members-panel">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {project.members?.map((m) => (
              <div key={m.id} className="nb-card p-4 flex items-center gap-3" data-testid={`member-${m.id}`}>
                <div className="w-10 h-10 border-2 border-black bg-[var(--tf-accent1)] grid place-items-center">
                  <UserRound size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">{m.name}</div>
                  <div className="text-xs text-[var(--tf-muted)] truncate">{m.email}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`nb-badge ${m.role === "admin" ? "bg-[var(--tf-secondary)]" : "bg-[var(--tf-accent1)]"}`}>
                    {m.role === "admin" && <ShieldCheck size={10} />} {m.role}
                  </span>
                  {m.id === project.owner_id && <span className="nb-badge bg-[var(--tf-primary)]">Owner</span>}
                  {canManage && m.id !== project.owner_id && (
                    <button
                      onClick={() => onRemoveMember(m.id)}
                      className="text-xs font-bold underline text-[var(--tf-danger)]"
                      data-testid={`remove-member-${m.id}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <CreateTaskDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        project={project}
        onCreated={(t) => setTasks((prev) => (prev.some((x) => x.id === t.id) ? prev : [t, ...prev]))}
      />
      <InviteMemberDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        projectId={id}
        onAdded={(m) => setProject((p) => ({
          ...p,
          members: p.members?.some((x) => x.id === m.id) ? p.members : [...(p.members || []), m],
          member_ids: p.member_ids?.includes(m.id) ? p.member_ids : [...(p.member_ids || []), m.id],
        }))}
      />
      <TaskDrawer
        open={!!selectedTask}
        task={selectedTask}
        project={project}
        user={user}
        canManage={canManage}
        onClose={() => setSelectedTask(null)}
        onUpdated={(updated) => setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))}
        onDelete={onDeleteTask}
      />
    </div>
  );
}
