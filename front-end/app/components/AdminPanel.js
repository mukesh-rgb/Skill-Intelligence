"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Database, RefreshCw, Wand2, Plus, Trash2, Save, Loader2, Layers, Briefcase, BookOpen, X,
  Zap, CheckCircle2, ExternalLink, Clock,
} from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Card, CardTitle, Button, Pill, Loading, ErrorBox, Notice, LEVELS } from "./ui";

const TABS = ["Overview", "Auto Updates", "Skills", "Roles", "Courses"];
const input = "w-full rounded-lg bg-white border border-line px-3 py-2 text-sm text-ink outline-none focus:border-ink";

export default function AdminPanel({ notify }) {
  const [tab, setTab] = useState("Overview");
  const [error, setError] = useState("");

  return (
    <div>
      <PageHeader title="Admin"
        description="Update skills, role requirements and the course catalogue. When a course changes, its links to concepts are recomputed by the AI mapper." />
      <div className="flex flex-wrap gap-2 mb-5">
        {TABS.map((t) => (
          <button key={t} onClick={() => { setTab(t); setError(""); }}
            aria-pressed={tab === t}
            className={`rounded-lg border px-3.5 py-2 text-sm transition-colors ${tab === t ? "border-ink bg-sun font-bold" : "border-line bg-white text-ink-soft hover:border-ink/40"}`}>{t}</button>
        ))}
      </div>
      {error && <div className="mb-5"><ErrorBox message={error} /></div>}
      {tab === "Overview" && <AdminOverview setError={setError} notify={notify} />}
      {tab === "Auto Updates" && <AdminAutoUpdates setError={setError} notify={notify} />}
      {tab === "Skills" && <AdminSkills setError={setError} notify={notify} />}
      {tab === "Roles" && <AdminRoles setError={setError} notify={notify} />}
      {tab === "Courses" && <AdminCourses setError={setError} notify={notify} />}
    </div>
  );
}

function ConfirmButton({ onConfirm, label = "Delete" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return (
    <Button variant="danger" onClick={() => (armed ? onConfirm() : setArmed(true))}>
      <Trash2 size={13} />{armed ? "Click again to confirm" : label}
    </Button>
  );
}

// ---------------- Overview ----------------
function AdminOverview({ setError, notify }) {
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState("");
  const load = () => api("/api/admin/stats").then(setStats).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const action = async (path, label) => {
    setBusy(path);
    try {
      const r = await api(path, { method: "POST" });
      notify?.(`${label}: ${Object.entries(r).map(([k, v]) => `${k.replaceAll("_", " ")} ${v}`).join(", ")}`);
      load();
    } catch (e) { setError(e.message); } finally { setBusy(""); }
  };

  if (!stats) return <Loading />;
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      <Card className="xl:col-span-2">
        <CardTitle icon={Database} title="Knowledge base" subtitle={`Similarity backend: ${stats.similarity_backend}`} color="text-violet-700" bg="bg-sun-soft" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[["Skills", stats.skills], ["Concepts", stats.subtopics], ["Roles", stats.roles], ["Courses", stats.courses],
            ["Course links", stats.coverage_links], ["Users", stats.users], ["Answers", stats.assessment_answers]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white border border-line p-4">
              <p className="text-xl font-bold">{v}</p><p className="text-[11px] text-muted mt-1">{k}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle icon={RefreshCw} title="Controlled updates" color="text-tag" bg="bg-sun-soft" />
        <p className="text-xs text-muted leading-relaxed mb-4">
          <b>Sync datasets</b> adds skills, concepts, roles and courses that are in the /datasets files but missing from the database.
          It never overwrites or deletes your edits.
        </p>
        <div className="space-y-2">
          <Button className="w-full" onClick={() => action("/api/admin/sync", "Sync complete")} disabled={!!busy}>
            {busy === "/api/admin/sync" ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}Sync datasets
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => action("/api/admin/remap-courses", "Remapped")} disabled={!!busy}>
            {busy === "/api/admin/remap-courses" ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}Recompute AI course mapping
          </Button>
        </div>
      </Card>
    </div>
  );
}

// ---------------- Skills ----------------
function AdminSkills({ setError, notify }) {
  const [tree, setTree] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(null);
  const [newSkill, setNewSkill] = useState({ name: "", category: "" });
  const [newSub, setNewSub] = useState({});
  const [prereqs, setPrereqs] = useState([]);

  const load = async (keep) => {
    try {
      const t = await api("/api/admin/hierarchy");
      setTree(t);
      const id = keep ?? t[0]?.id;
      setSelectedId(id);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const skill = tree?.find((s) => s.id === selectedId);
  useEffect(() => {
    if (!skill || !tree) return;
    setForm({ name: skill.name, category: skill.category, description: skill.description || "" });
    setPrereqs(skill.prerequisites.map((p) => ({ skill_id: tree.find((s) => s.name === p.skill)?.id, level: p.level })));
  }, [skill?.id, tree]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, message) => {
    try { await fn(); notify?.(message); } catch (e) { setError(e.message); }
  };

  if (!tree) return <Loading />;
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <Card className="xl:col-span-4 !p-5">
        <p className="text-[10px] text-muted font-semibold mb-3">{tree.length} skills</p>
        <div className="space-y-1 max-h-[520px] overflow-y-auto pr-1 mb-4">
          {tree.map((s) => (
            <button key={s.id} onClick={() => setSelectedId(s.id)}
              className={` w-full text-left text-sm rounded-lg px-3 py-2 transition ${ s.id === selectedId ? " bg-sun-soft text-ink " : " text-muted hover:bg-line-soft "}`}>
              {s.name} <span className="text-[10px] text-faint">· {s.category}</span>
            </button>
          ))}
        </div>
        <div className="space-y-2 border-t border-line pt-4">
          <input className={input} placeholder="New skill name" value={newSkill.name} onChange={(e) => setNewSkill({ ...newSkill, name: e.target.value })} />
          <input className={input} placeholder="Category" value={newSkill.category} onChange={(e) => setNewSkill({ ...newSkill, category: e.target.value })} />
          <Button className="w-full" disabled={!newSkill.name.trim()} onClick={() => run(async () => {
            const r = await api("/api/admin/skills", { method: "POST", body: { name: newSkill.name, category: newSkill.category || "Other" } });
            setNewSkill({ name: "", category: "" }); await load(r.id);
          }, "Skill added")}><Plus size={13} />Add skill</Button>
        </div>
      </Card>

      {skill && form && (
        <div className="xl:col-span-8 space-y-5">
          <Card>
            <CardTitle icon={Layers} title={`Edit ${skill.name}`} color="text-violet-700" bg="bg-sun-soft" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              <textarea className={`${input} md:col-span-2 `} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <p className="text-[10px] text-muted font-semibold mt-5 mb-2">Prerequisites (before this skill&apos;s Fundamentals)</p>
            <div className="space-y-2">
              {prereqs.map((p, i) => (
                <div key={i} className="flex gap-2">
                  <select className={input} value={p.skill_id || ""} onChange={(e) => setPrereqs(prereqs.map((x, j) => j === i ? { ...x, skill_id: Number(e.target.value) } : x))}>
                    <option value="">Choose skill</option>
                    {tree.filter((s) => s.id !== skill.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <select className={input} value={p.level} onChange={(e) => setPrereqs(prereqs.map((x, j) => j === i ? { ...x, level: e.target.value } : x))}>
                    {LEVELS.map((l) => <option key={l}>{l}</option>)}
                  </select>
                  <button onClick={() => setPrereqs(prereqs.filter((_, j) => j !== i))} className="text-muted hover:text-hot px-2"><X size={14} /></button>
                </div>
              ))}
              <button onClick={() => setPrereqs([...prereqs, { skill_id: null, level: "Fundamentals" }])} className="text-xs text-tag hover:underline">+ Add prerequisite</button>
            </div>
            <div className="flex flex-wrap gap-2 justify-end mt-5">
              <ConfirmButton label="Delete skill" onConfirm={() => run(async () => { await api(`/api/admin/skills/${skill.id}`, { method: "DELETE" }); await load(); }, "Skill deleted")} />
              <Button onClick={() => run(async () => {
                await api(`/api/admin/skills/${skill.id}`, { method: "PUT", body: form });
                await api(`/api/admin/skills/${skill.id}/prerequisites`, { method: "PUT", body: prereqs.filter((p) => p.skill_id) });
                await load(skill.id);
              }, "Skill saved")}><Save size={13} />Save skill</Button>
            </div>
          </Card>

          {skill.topics.map((topic) => (
            <Card key={topic.id}>
              <div className="flex items-center gap-2 mb-4"><Pill tone="cyan">{topic.level}</Pill><span className="text-[11px] text-muted">{topic.subtopics.length} concepts</span></div>
              <div className="space-y-2">
                {topic.subtopics.map((st) => <SubtopicRow key={st.id} st={st} onSaved={() => load(skill.id)} setError={setError} notify={notify} />)}
              </div>
              <div className="flex flex-col md:flex-row gap-2 mt-4">
                <input className={input} placeholder="New concept name" value={newSub[topic.id] || ""} onChange={(e) => setNewSub({ ...newSub, [topic.id]: e.target.value })} />
                <Button disabled={!(newSub[topic.id] || "").trim()} onClick={() => run(async () => {
                  await api(`/api/admin/topics/${topic.id}/subtopics`, { method: "POST", body: { name: newSub[topic.id], difficulty: 3, importance: 3 } });
                  setNewSub({ ...newSub, [topic.id]: "" }); await load(skill.id);
                }, "Concept added")}><Plus size={13} />Add</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function SubtopicRow({ st, onSaved, setError, notify }) {
  const [f, setF] = useState({ name: st.name, difficulty: st.difficulty, importance: st.importance });
  const dirty = f.name !== st.name || f.difficulty !== st.difficulty || f.importance !== st.importance;
  const save = async () => {
    try { await api(`/api/admin/subtopics/${st.id}`, { method: "PUT", body: f }); notify?.("Concept saved"); onSaved(); }
    catch (e) { setError(e.message); }
  };
  const del = async () => {
    try { await api(`/api/admin/subtopics/${st.id}`, { method: "DELETE" }); notify?.("Concept deleted"); onSaved(); }
    catch (e) { setError(e.message); }
  };
  return (
    <div className="flex flex-col md:flex-row gap-2 md:items-center">
      <input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <label className="flex items-center gap-1 text-[10px] text-muted">Diff
        <select className={`${input} !w-16 `} value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label className="flex items-center gap-1 text-[10px] text-muted">Imp
        <select className={`${input} !w-16 `} value={f.importance} onChange={(e) => setF({ ...f, importance: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
      <div className="flex gap-1">
        <Button variant="ghost" disabled={!dirty} onClick={save}><Save size={12} /></Button>
        <Button variant="danger" onClick={del} title="Delete concept"><Trash2 size={12} /></Button>
      </div>
    </div>
  );
}

// ---------------- Roles ----------------
const emptyRole = { id: null, name: "", slug: "", description: "", requirements: [] };

function AdminRoles({ setError, notify }) {
  const [roles, setRoles] = useState(null);
  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState(emptyRole);

  const load = async (keepId) => {
    try {
      const [r, s] = await Promise.all([api("/api/admin/roles"), api("/api/admin/hierarchy")]);
      setRoles(r); setSkills(s);
      const pick = r.find((x) => x.id === keepId) || r[0];
      if (pick) edit(pick);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (r) => setForm({ id: r.id, name: r.name, slug: r.slug, description: r.description || "",
    requirements: r.requirements.map((q) => ({ skill_id: q.skill_id, importance: q.importance, target_level: q.target_level })) });

  const setReq = (i, patch) => setForm({ ...form, requirements: form.requirements.map((q, j) => (j === i ? { ...q, ...patch } : q)) });

  const save = async () => {
    try {
      const body = { name: form.name, slug: form.slug, description: form.description, requirements: form.requirements.filter((q) => q.skill_id) };
      const r = form.id ? await api(`/api/admin/roles/${form.id}`, { method: "PUT", body }) : await api("/api/admin/roles", { method: "POST", body });
      notify?.("Role saved"); await load(r.id);
    } catch (e) { setError(e.message); }
  };

  if (!roles) return <Loading />;
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <Card className="xl:col-span-4 !p-5">
        <div className="space-y-1 mb-4">
          {roles.map((r) => (
            <button key={r.id} onClick={() => edit(r)}
              className={` w-full text-left text-sm rounded-lg px-3 py-2 transition ${ r.id === form.id ? " bg-sun-soft text-ink " : " text-muted hover:bg-line-soft "}`}>
              {r.name}
            </button>
          ))}
        </div>
        <Button variant="ghost" className="w-full" onClick={() => setForm(emptyRole)}><Plus size={13} />New role</Button>
      </Card>
      <Card className="xl:col-span-8">
        <CardTitle icon={Briefcase} title={form.id ? `Edit ${form.name}` : "New role"} color="text-tag" bg="bg-sun-soft" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <input className={input} placeholder="Role name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={input} placeholder="slug-like-this" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} />
          <textarea className={`${input} md:col-span-2 `} rows={2} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <p className="text-[10px] text-muted font-semibold mb-2">Required skills</p>
        <div className="space-y-2">
          {form.requirements.map((q, i) => (
            <div key={i} className="flex flex-col md:flex-row gap-2">
              <select className={input} value={q.skill_id || ""} onChange={(e) => setReq(i, { skill_id: Number(e.target.value) })}>
                <option value="">Choose skill</option>
                {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select className={input} value={q.importance} onChange={(e) => setReq(i, { importance: e.target.value })}>
                {["core", "important", "optional"].map((x) => <option key={x}>{x}</option>)}
              </select>
              <select className={input} value={q.target_level} onChange={(e) => setReq(i, { target_level: e.target.value })}>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
              <button onClick={() => setForm({ ...form, requirements: form.requirements.filter((_, j) => j !== i) })} className="text-muted hover:text-hot px-2"><X size={14} /></button>
            </div>
          ))}
          <button onClick={() => setForm({ ...form, requirements: [...form.requirements, { skill_id: null, importance: "important", target_level: "Fundamentals" }] })}
            className="text-xs text-tag hover:underline">+ Add required skill</button>
        </div>
        <div className="flex flex-wrap gap-2 justify-end mt-5">
          {form.id && <ConfirmButton label="Delete role" onConfirm={async () => {
            try { await api(`/api/admin/roles/${form.id}`, { method: "DELETE" }); notify?.("Role deleted"); setForm(emptyRole); await load(); } catch (e) { setError(e.message); }
          }} />}
          <Button onClick={save} disabled={!form.name || !form.slug}><Save size={13} />Save role</Button>
        </div>
      </Card>
    </div>
  );
}

// ---------------- Courses ----------------
const emptyCourse = { id: null, title: "", provider: "", url: "https://", level: "Beginner", duration: "medium", cost: "free",
  evidence: "platform", description: "", covers: [] };

function AdminCourses({ setError, notify }) {
  const [courses, setCourses] = useState(null);
  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState(emptyCourse);
  const [q, setQ] = useState("");

  const load = async (keepId) => {
    try {
      const [c, s] = await Promise.all([api("/api/admin/courses"), api("/api/admin/hierarchy")]);
      setCourses(c); setSkills(s);
      const pick = c.find((x) => x.id === keepId);
      if (pick) setForm({ ...pick });
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (courses || []).filter((c) => !q || `${c.title} ${c.provider}`.toLowerCase().includes(q.toLowerCase())), [courses, q]);

  const save = async () => {
    try {
      const body = { title: form.title, provider: form.provider, url: form.url, level: form.level, duration: form.duration,
        cost: form.cost, evidence: form.evidence, description: form.description, covers: form.covers.filter((c) => c.skill) };
      const r = form.id ? await api(`/api/admin/courses/${form.id}`, { method: "PUT", body }) : await api("/api/admin/courses", { method: "POST", body });
      notify?.(`Course saved · ${r.coverage_links} concept links mapped`); await load(r.id);
    } catch (e) { setError(e.message); }
  };

  if (!courses) return <Loading />;
  const sel = (key, options) => (
    <select className={input} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <Card className="xl:col-span-5 !p-5">
        <input className={`${input} mb-3 `} placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="space-y-1 max-h-[560px] overflow-y-auto pr-1 mb-4">
          {list.map((c) => (
            <button key={c.id} onClick={() => setForm({ ...c })}
              className={` w-full text-left rounded-lg px-3 py-2 transition ${ c.id === form.id ? " bg-sun-soft " : " hover:bg-line-soft "}`}>
              <p className="text-sm text-ink truncate">{c.title}</p>
              <p className="text-[10px] text-faint">{c.provider} · {c.coverage_links} concept links</p>
            </button>
          ))}
        </div>
        <Button variant="ghost" className="w-full" onClick={() => setForm(emptyCourse)}><Plus size={13} />New course</Button>
      </Card>
      <Card className="xl:col-span-7">
        <CardTitle icon={BookOpen} title={form.id ? "Edit course" : "New course"} color="text-go" bg="bg-go-soft" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input className={`${input} md:col-span-2 `} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className={input} placeholder="Provider" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
          <input className={input} placeholder="https://..." value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          {sel("level", ["Beginner", "Intermediate", "Advanced"])}
          {sel("duration", ["short", "medium", "long"])}
          {sel("cost", ["free", "freemium", "paid"])}
          {sel("evidence", ["official", "university", "expert", "platform", "community"])}
          <textarea className={`${input} md:col-span-2 `} rows={4} placeholder="Describe what the course teaches. The AI mapper reads this to link the course to specific concepts."
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <p className="text-[10px] text-muted font-semibold mt-5 mb-2">Covers (skill + level)</p>
        <div className="space-y-2">
          {form.covers.map((c, i) => (
            <div key={i} className="flex gap-2">
              <select className={input} value={c.skill} onChange={(e) => setForm({ ...form, covers: form.covers.map((x, j) => j === i ? { ...x, skill: e.target.value } : x) })}>
                <option value="">Choose skill</option>
                {skills.map((s) => <option key={s.id}>{s.name}</option>)}
              </select>
              <select className={input} value={c.level} onChange={(e) => setForm({ ...form, covers: form.covers.map((x, j) => j === i ? { ...x, level: e.target.value } : x) })}>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
              <button onClick={() => setForm({ ...form, covers: form.covers.filter((_, j) => j !== i) })} className="text-muted hover:text-hot px-2"><X size={14} /></button>
            </div>
          ))}
          <button onClick={() => setForm({ ...form, covers: [...form.covers, { skill: "", level: "Fundamentals" }] })} className="text-xs text-tag hover:underline">+ Add coverage</button>
        </div>
        <div className="mt-5"><Notice tone="cyan">Only add courses you have checked yourself. Use the evidence type honestly: official docs, university, expert-led, hands-on platform or community.</Notice></div>
        <div className="flex flex-wrap gap-2 justify-end mt-5">
          {form.id && <ConfirmButton label="Delete course" onConfirm={async () => {
            try { await api(`/api/admin/courses/${form.id}`, { method: "DELETE" }); notify?.("Course deleted"); setForm(emptyCourse); await load(); } catch (e) { setError(e.message); }
          }} />}
          <Button onClick={save} disabled={!form.title || !form.provider || !form.url}><Save size={13} />Save course</Button>
        </div>
      </Card>
    </div>
  );
}

// ---------------- Automatic course updates ----------------
const SOURCE_LABEL = { microsoft_learn: "Microsoft Learn", coursera: "Coursera" };

function AdminAutoUpdates({ setError, notify }) {
  const [status, setStatus] = useState(null);
  const [view, setView] = useState("pending");
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(null);

  const loadStatus = () => api("/api/admin/course-sync").then(setStatus).catch((e) => setError(e.message));
  const loadItems = (v = view) => api(`/api/admin/candidates?status=${v}`).then(setItems).catch((e) => setError(e.message));

  useEffect(() => { loadStatus(); loadItems(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // While an update is running, refresh every 10 seconds
  useEffect(() => {
    if (!status?.running) return;
    const t = setInterval(() => { loadStatus(); loadItems(); }, 10000);
    return () => clearInterval(t);
  }, [status?.running]); // eslint-disable-line react-hooks/exhaustive-deps

  const runNow = async () => {
    try {
      const r = await api("/api/admin/course-sync", { method: "POST" });
      notify?.(r.message);
      setTimeout(loadStatus, 1500);
    } catch (e) { setError(e.message); }
  };

  const act = async (id, action) => {
    setBusy(id);
    try {
      await api(`/api/admin/candidates/${id}/${action}`, { method: "POST", body: {} });
      notify?.(action === "approve" ? "Course published" : "Course removed");
      loadItems(); loadStatus();
    } catch (e) { setError(e.message); } finally { setBusy(null); }
  };

  const switchView = (v) => { setView(v); setItems(null); loadItems(v); };

  if (!status) return <Loading />;
  const last = status.runs[0];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card glow className="xl:col-span-2">
          <CardTitle icon={Zap} title="Automatic course updates"
            subtitle={status.enabled ? `Runs every ${status.interval_hours} hours · Microsoft Learn + Coursera catalogues` : "Disabled (AUTO_COURSE_SYNC=0)"}
            color="text-tag" bg="bg-sun-soft"
            right={<Button onClick={runNow} disabled={status.running}>
              {status.running ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              {status.running ? "Updating..." : "Run now"}
            </Button>} />
          <p className="text-xs text-muted leading-relaxed mb-4">
            New courses are fetched automatically. The AI skips anything unrelated to the skill hierarchy, maps the rest to
            concepts, and <b>publishes courses with confidence at or above {Math.round(status.auto_publish_confidence * 100)}%</b>{" "}
            straight away. Less certain matches wait below for your approval.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["Auto-published", status.counts.auto_published, "text-go"], ["Waiting for review", status.counts.pending, "text-warm"],
              ["Approved", status.counts.approved, "text-tag"], ["Rejected", status.counts.rejected, "text-muted"]].map(([k, v, tone]) => (
              <div key={k} className="rounded-xl bg-white border border-line p-4">
                <p className={` text-xl font-bold ${tone}`}>{v}</p><p className="text-[11px] text-muted mt-1">{k}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle icon={Clock} title="Last update" color="text-violet-700" bg="bg-sun-soft" />
          {!last ? <p className="text-xs text-muted">No update has run yet. The first one starts about a minute after the backend starts, or click Run now.</p> : (
            <div className="text-xs text-muted space-y-1.5">
              <p>{last.started_at ? new Date(last.started_at).toLocaleString() : ""} · {last.trigger}{!last.finished_at && " · running"}</p>
              {last.stats?.fetched !== undefined && <>
                <p>Fetched: <span className="text-ink">{last.stats.fetched}</span></p>
                <p>New &amp; relevant: <span className="text-ink">{(last.stats.auto_published || 0) + (last.stats.pending || 0)}</span></p>
                <p>Skipped (unrelated): <span className="text-ink">{last.stats.irrelevant}</span></p>
                <p>Already known: <span className="text-ink">{(last.stats.already_seen || 0) + (last.stats.already_in_catalogue || 0)}</span></p>
              </>}
              {last.stats?.errors && Object.entries(last.stats.errors).map(([k, v]) => (
                <p key={k} className="text-hot">{SOURCE_LABEL[k] || k}: {v}</p>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {[["pending", "Waiting for review"], ["auto_published", "Auto-published"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([v, label]) => (
          <button key={v} onClick={() => switchView(v)}
            className={` text-xs px-4 py-2 rounded-xl border transition ${ view === v ? " border-ink bg-sun-soft text-ink " : " border-line text-muted hover:text-ink "}`}>{label}</button>
        ))}
      </div>

      {items === null ? <Loading /> : items.length === 0 ? (
        <Card><p className="text-xs text-muted">Nothing here.</p></Card>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Card key={c.id} className="!p-5">
              <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1 min-w-0">
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold hover:text-tag inline-flex items-center gap-1.5">
                    {c.title}<ExternalLink size={12} className="text-muted" />
                  </a>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <Pill tone="purple">{SOURCE_LABEL[c.source] || c.source}</Pill>
                    <Pill tone="blue">{c.level}</Pill>
                    <Pill tone="gray">{c.cost}</Pill>
                    <Pill tone={c.confidence >= (status.auto_publish_confidence || 0.6) ? "emerald" : "amber"}>AI confidence {Math.round(c.confidence * 100)}%</Pill>
                  </div>
                  <p className="text-[11px] text-muted mt-2 line-clamp-2">{c.description}</p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {c.proposed_covers.map((cv) => <Pill key={`${cv.skill}-${cv.level}`} tone="cyan">{cv.skill} · {cv.level}</Pill>)}
                  </div>
                  {c.matched_concepts?.length > 0 && (
                    <p className="text-[10px] text-faint mt-2">Matched: {c.matched_concepts.slice(0, 5).map((m) => m.subtopic).join(" · ")}</p>
                  )}
                </div>
                <div className="flex lg:flex-col gap-2 lg:w-40 shrink-0">
                  {(c.status === "pending" || c.status === "rejected") && (
                    <Button onClick={() => act(c.id, "approve")} disabled={busy === c.id}><CheckCircle2 size={13} />Approve</Button>
                  )}
                  {c.status !== "rejected" && (
                    <Button variant="danger" onClick={() => act(c.id, "reject")} disabled={busy === c.id}>
                      <Trash2 size={13} />{c.status === "pending" ? "Reject" : "Remove"}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
