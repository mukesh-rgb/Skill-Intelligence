"use client";

import { useEffect, useState } from "react";
import { Trash2, ExternalLink, TrendingUp, TrendingDown, Loader2, Save, BookOpen, Minus } from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Card, Button, Pill, ProgressBar, Loading, ErrorBox, Notice, Empty, TIER_TONE } from "./ui";

const STATUS_OPTIONS = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
];
const STATUS_LABEL = { known: "Know", not_learned: "Not learned", unsure: "Not sure" };

export default function LearningProgress({ goTo, onChanged, notify }) {
  const [data, setData] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("current");
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [p, s] = await Promise.all([api("/api/progress"), api("/api/assessment/snapshots")]);
      setData(p);
      setSnapshots(s);
      if (s.length && !before) setBefore(String(s[0].id));
    } catch (e) {
      setError(e.message);
      setData((d) => d || { enrollments: [], counts: {}, to_reassess: [], coverage_history: [] });
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (id, body) => {
    setData((d) => ({
      ...d,
      enrollments: d.enrollments.map((e) => (e.id === id ? { ...e, ...body } : e)),
    }));
    try {
      await api(`/api/enrollments/${id}`, { method: "PATCH", body });
      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async (id) => {
    try {
      await api(`/api/enrollments/${id}`, { method: "DELETE" });
      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message);
    }
  };

  const compare = async () => {
    if (!before) return;
    setComparing(true);
    try {
      setComparison(await api(`/api/assessment/compare?before=${before}&after=${after}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setComparing(false);
    }
  };

  const saveSnapshot = async () => {
    setSaving(true);
    try {
      const snap = await api("/api/assessment/snapshots", { method: "POST", body: {} });
      notify?.(`Saved "${snap.label}".`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!data) return <Loading text="Loading your progress..." />;
  const c = data.counts || {};

  return (
    <div>
      <PageHeader title="Your progress"
        description="Update your courses as you study. Then mark your skills again and compare to see what changed." />

      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      <section className="rounded-3xl bg-sun-soft border border-sun/70 p-5 md:p-6 grid grid-cols-2 lg:grid-cols-4 gap-3 mb-10">
        <Metric label="Courses in plan" value={data.enrollments.length} />
        <Metric label="In progress" value={c.in_progress || 0} />
        <Metric label="Completed" value={c.completed || 0} color="text-go" />
        <Metric label="Average progress" value={`${data.average_progress || 0}%`} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
        {/* COURSES */}
        <section className="lg:col-span-7">
          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-4">My courses</h2>
          {data.enrollments.length === 0 ? (
            <Empty icon={BookOpen} title="No courses in your plan yet"
              text="Add courses from the Courses page and they'll show up here."
              action={<Button onClick={() => goTo?.("Learning Pathway")}>Browse courses</Button>} />
          ) : (
            <div className="space-y-3">
              {data.enrollments.map((e) => (
                <Card key={e.id} className="!p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a href={e.course.url} target="_blank" rel="noopener noreferrer"
                        className="text-[15px] font-bold hover:underline inline-flex items-center gap-1.5">
                        {e.course.title}<ExternalLink size={13} className="text-muted" />
                      </a>
                      <p className="text-[13px] text-muted mt-0.5">{e.course.provider}</p>
                    </div>
                    <button onClick={() => remove(e.id)} className="text-faint hover:text-hot p-1" aria-label={`Remove ${e.course.title}`}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="flex flex-col md:flex-row md:items-center gap-4 mt-4">
                    <div className="flex rounded-lg border border-line overflow-hidden shrink-0" role="group" aria-label="Course status">
                      {STATUS_OPTIONS.map((o) => (
                        <button key={o.value} onClick={() => update(e.id, { status: o.value })} aria-pressed={e.status === o.value}
                          className={`text-[13px] px-3 py-1.5 border-r border-line last:border-0 ${e.status === o.value
                            ? (o.value === "completed" ? "bg-go text-white font-bold" : "bg-ink text-white font-bold")
                            : "bg-white text-ink-soft hover:bg-line-soft"}`}>{o.label}</button>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 flex-1">
                      <input type="range" min="0" max="100" step="10" defaultValue={e.progress}
                        key={`${e.id}-${e.progress}`}
                        onMouseUp={(ev) => update(e.id, { progress: Number(ev.currentTarget.value) })}
                        onTouchEnd={(ev) => update(e.id, { progress: Number(ev.currentTarget.value) })}
                        onKeyUp={(ev) => update(e.id, { progress: Number(ev.currentTarget.value) })}
                        className="flex-1 accent-ink" aria-label="Course progress" />
                      <span className="text-sm font-bold w-11 text-right">{e.progress}%</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* TO REASSESS */}
        <section className="lg:col-span-5">
          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-4">Mark these again</h2>
          <Card>
            {data.to_reassess.length === 0 ? (
              <p className="text-sm text-muted leading-relaxed">
                When you complete a course, the gap concepts it teaches show up here so you can update your answers.
              </p>
            ) : (
              <>
                <p className="text-sm text-ink-soft mb-3">You finished courses that teach these concepts:</p>
                <div className="flex flex-wrap gap-1.5 mb-5">
                  {data.to_reassess.map((g) => (
                    <Pill key={g.subtopic_id} tone={TIER_TONE[g.tier]} title={`${g.skill} · ${g.level}`}>{g.subtopic}</Pill>
                  ))}
                </div>
                <Button onClick={() => goTo?.("Skill Assessment")} className="w-full">Mark them again</Button>
              </>
            )}
            <div className="mt-5"><Notice>{data.note}</Notice></div>
          </Card>
        </section>
      </div>

      {/* COMPARISON */}
      <section className="mb-10">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">Compare before and after</h2>
            <p className="text-sm text-muted mt-1">Pick an earlier snapshot and compare it with a later one or your answers today.</p>
          </div>
          <Button variant="ghost" onClick={saveSnapshot} disabled={saving}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save a snapshot now
          </Button>
        </div>
        <Card>
          {snapshots.length === 0 ? (
            <p className="text-sm text-muted">Save a snapshot of your answers first. After you learn, mark your skills again and compare.</p>
          ) : (
            <>
              <div className="flex flex-col md:flex-row gap-3 md:items-end mb-6">
                <Select label="Before" value={before} onChange={setBefore}
                  options={snapshots.map((s) => ({ value: String(s.id), label: `${s.label} · ${s.created_at ? new Date(s.created_at).toLocaleDateString() : ""}` }))} />
                <Select label="After" value={after} onChange={setAfter}
                  options={[{ value: "current", label: "My answers today" },
                    ...snapshots.map((s) => ({ value: String(s.id), label: `${s.label} · ${s.created_at ? new Date(s.created_at).toLocaleDateString() : ""}` }))]} />
                <Button onClick={compare} disabled={comparing || !before} className="md:mb-0.5">
                  {comparing ? <Loader2 size={15} className="animate-spin" /> : <TrendingUp size={15} />}Compare
                </Button>
              </div>

              {comparison && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-base font-bold mb-3">By skill</h3>
                    <div className="space-y-2">
                      {comparison.skills.map((s) => (
                        <div key={s.skill} className="rounded-xl border border-line px-4 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold">{s.skill}</span>
                            <Change value={s.change} />
                          </div>
                          <div className="grid grid-cols-2 gap-3 mt-2">
                            <div>
                              <ProgressBar value={s.before?.score || 0} tone="sun" />
                              <p className="text-xs text-muted mt-1">Before: {s.before ? `${Math.round(s.before.score * 100)}%, ${s.before.level}` : "not marked"}</p>
                            </div>
                            <div>
                              <ProgressBar value={s.after?.score || 0} />
                              <p className="text-xs text-muted mt-1">After: {s.after ? `${Math.round(s.after.score * 100)}%, ${s.after.level}` : "not marked"}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-base font-bold mb-3">
                      Changed answers <span className="font-medium text-muted">· {comparison.improved} up, {comparison.declined} down</span>
                    </h3>
                    <ul className="max-h-[420px] overflow-y-auto pr-1 rounded-xl border border-line">
                      {comparison.changes.map((ch) => (
                        <li key={`${ch.skill}-${ch.subtopic}`} className="flex items-center justify-between gap-3 text-[13px] px-3 py-2.5 border-b border-line-soft last:border-0">
                          <span className="min-w-0 truncate">{ch.subtopic} <span className="text-muted">· {ch.skill}</span></span>
                          <span className={`shrink-0 font-semibold ${ch.direction === "improved" ? "text-go" : "text-hot"}`}>
                            {STATUS_LABEL[ch.before] || "—"} to {STATUS_LABEL[ch.after] || "—"}
                          </span>
                        </li>
                      ))}
                      {comparison.changes.length === 0 && <li className="text-sm text-muted p-3">No answers changed between these two.</li>}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </section>

      {data.coverage_history.length > 0 && (
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">Gap report history</h2>
            <Button variant="ghost" onClick={() => goTo?.("Skill Gap Analysis")}>Open skill gaps</Button>
          </div>
          <Card>
            <div className="space-y-3">
              {data.coverage_history.slice().reverse().slice(0, 8).map((h) => (
                <div key={h.id} className="flex items-center gap-3 text-[13px]">
                  <span className="text-muted w-24 shrink-0">{h.created_at ? new Date(h.created_at).toLocaleDateString() : ""}</span>
                  <span className="font-semibold w-36 shrink-0 truncate">{h.role}</span>
                  <ProgressBar value={h.coverage} tone="sun" />
                  <span className="font-bold w-10 text-right">{Math.round(h.coverage * 100)}%</span>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}
    </div>
  );
}

function Metric({ label, value, color = "text-ink" }) {
  return (
    <div className="rounded-xl bg-white px-4 py-3.5">
      <p className={`text-[26px] font-extrabold ${color}`}>{value}</p>
      <p className="text-[13px] text-muted">{label}</p>
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="flex-1">
      <span className="text-sm font-semibold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field mt-1.5 !py-2.5">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function Change({ value }) {
  const pct = Math.round(value * 100);
  if (pct > 0) return <span className="text-[13px] font-bold text-go inline-flex items-center gap-1"><TrendingUp size={14} />+{pct}%</span>;
  if (pct < 0) return <span className="text-[13px] font-bold text-hot inline-flex items-center gap-1"><TrendingDown size={14} />{pct}%</span>;
  return <span className="text-[13px] text-muted inline-flex items-center gap-1"><Minus size={14} />No change</span>;
}
