"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, X, HelpCircle, Search, Save, FileText, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Card, Button, Pill, ProgressBar, Loading, ErrorBox, Notice, LEVELS } from "./ui";
import SkillIcon from "./SkillIcon";

const OPTIONS = [
  { value: "known", label: "I know this", icon: Check, active: "bg-go text-white border-go" },
  { value: "not_learned", label: "Not learned", icon: X, active: "bg-hot text-white border-hot" },
  { value: "unsure", label: "Not sure", icon: HelpCircle, active: "bg-sun text-ink border-sun-deep" },
];

export default function SkillAssessment({ onChanged, notify }) {
  const [skills, setSkills] = useState([]);
  const [answers, setAnswers] = useState({});
  const [summary, setSummary] = useState([]);
  const [resumeSkills, setResumeSkills] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState("saved");
  const [snapshotting, setSnapshotting] = useState(false);

  const pending = useRef({});
  const timer = useRef(null);

  useEffect(() => {
    Promise.all([api("/api/skills"), api("/api/assessment")])
      .then(([skillData, assessment]) => {
        setSkills(skillData);
        setAnswers(assessment.answers || {});
        setSummary(assessment.summary || []);
        setResumeSkills(assessment.resume_skills || []);
        const fromResume = skillData.find((s) => (assessment.resume_skills || []).includes(s.name));
        setSelectedId((fromResume || skillData[0])?.id ?? null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Debounced save of changed answers
  const flush = useCallback(async () => {
    const batch = pending.current;
    pending.current = {};
    if (!Object.keys(batch).length) return;
    setSaveState("saving");
    try {
      const data = await api("/api/assessment", { method: "PUT", body: { answers: batch } });
      setSummary(data.summary || []);
      setSaveState("saved");
      onChanged?.();
    } catch (e) {
      setSaveState("error");
      setError(e.message);
    }
  }, [onChanged]);

  const setMany = (ids, status) => {
    setAnswers((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        if (status === null) delete next[id];
        else next[id] = status;
        pending.current[id] = status;
      });
      return next;
    });
    setSaveState("pending");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  const toggle = (id, status) => setMany([id], answers[id] === status ? null : status);

  const categories = useMemo(() => ["All", ...Array.from(new Set(skills.map((s) => s.category))).sort()], [skills]);
  const summaryBySkill = useMemo(() => Object.fromEntries(summary.map((s) => [s.skill_id, s])), [summary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills
      .filter((s) => category === "All" || s.category === category)
      .filter((s) => !q || s.name.toLowerCase().includes(q) ||
        s.topics.some((t) => t.subtopics.some((st) => st.name.toLowerCase().includes(q))))
      .sort((a, b) => {
        const ra = resumeSkills.includes(a.name) ? 0 : 1;
        const rb = resumeSkills.includes(b.name) ? 0 : 1;
        return ra - rb || a.name.localeCompare(b.name);
      });
  }, [skills, query, category, resumeSkills]);

  const selected = skills.find((s) => s.id === selectedId);
  const selectedSummary = selected ? summaryBySkill[selected.id] : null;
  const totalAnswered = Object.keys(answers).length;
  const totalSubtopics = skills.reduce((n, s) => n + s.topics.reduce((m, t) => m + t.subtopics.length, 0), 0);

  const counts = (skill) => {
    const ids = skill.topics.flatMap((t) => t.subtopics.map((st) => st.id));
    return { answered: ids.filter((id) => answers[id]).length, total: ids.length };
  };

  const saveSnapshot = async () => {
    setSnapshotting(true);
    await flush();
    try {
      const snap = await api("/api/assessment/snapshots", { method: "POST", body: {} });
      notify?.(`Saved "${snap.label}". Compare it later under Progress.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSnapshotting(false);
    }
  };

  if (loading) return <Loading text="Loading skills..." />;

  return (
    <div>
      <PageHeader title="Mark the skills you know"
        description="Pick a skill, then mark each concept. No percentages and nothing to type.">
        <SaveIndicator state={saveState} />
        <Button variant="ghost" onClick={saveSnapshot} disabled={snapshotting || totalAnswered === 0}
          title="Save today's answers so you can compare them later in Progress">
          {snapshotting ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Save a snapshot
        </Button>
      </PageHeader>

      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* SKILL LIST */}
        <aside className="lg:col-span-4">
          <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 shadow-card focus-within:border-ink">
            <Search size={16} className="text-faint" />
            <span className="sr-only">Search skills</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a skill or concept"
              className="w-full py-3 text-sm bg-transparent outline-none placeholder:text-faint" />
          </label>
          <div className="flex gap-2 overflow-x-auto no-scrollbar mt-3 pb-1">
            {categories.map((c) => (
              <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[13px] transition-colors ${category === c ? "border-ink bg-sun font-bold" : "border-line bg-white text-ink-soft hover:border-ink/40"}`}>
                {c}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted mt-4 mb-2">{totalAnswered} of {totalSubtopics} concepts marked</p>
          <div className="space-y-1.5 lg:max-h-[640px] overflow-y-auto pr-1">
            {filtered.map((skill) => {
              const { answered, total } = counts(skill);
              const s = summaryBySkill[skill.id];
              const active = skill.id === selectedId;
              return (
                <button key={skill.id} onClick={() => setSelectedId(skill.id)} aria-current={active || undefined}
                  className={`w-full text-left rounded-xl px-3 py-3 flex items-center gap-3 border-2 transition-colors ${active ? "border-ink bg-sun-wash" : "border-transparent hover:bg-line-soft"}`}>
                  <SkillIcon name={skill.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold truncate">{skill.name}</span>
                      {resumeSkills.includes(skill.name) && <FileText size={13} className="text-muted shrink-0" aria-label="On your resume" />}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <ProgressBar value={total ? answered / total : 0} tone="sun" />
                      <span className="text-xs text-muted shrink-0">{answered}/{total}</span>
                    </div>
                    {s && <p className="text-xs text-muted mt-1">{s.level}</p>}
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && <p className="text-sm text-muted p-3">No skill matches that search.</p>}
          </div>
        </aside>

        {/* SELECTED SKILL */}
        <div className="lg:col-span-8 space-y-5">
          {selected && (
            <>
              <section className="rounded-3xl bg-sun-soft border border-sun/70 p-6">
                <div className="flex items-start gap-4">
                  <SkillIcon name={selected.name} size={64} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-2xl font-extrabold tracking-tight">{selected.name}</h2>
                      {resumeSkills.includes(selected.name) && <Pill tone="sun"><FileText size={11} />On your resume</Pill>}
                    </div>
                    <p className="text-sm text-ink-soft mt-1 leading-relaxed">{selected.description}</p>
                  </div>
                </div>
                <div className="mt-5 grid sm:grid-cols-[180px_1fr] gap-5 items-center">
                  <div>
                    <p className="text-sm text-ink-soft">Your level (estimate)</p>
                    <p className="text-xl font-extrabold">{selectedSummary?.level || "Not marked yet"}</p>
                    <p className="text-xs text-muted mt-0.5">Confidence: {selectedSummary?.confidence || "—"}</p>
                  </div>
                  <div className="space-y-2">
                    {LEVELS.map((lv) => {
                      const v = selectedSummary?.levels?.[lv] || 0;
                      return (
                        <div key={lv} className="flex items-center gap-3">
                          <span className="text-[13px] w-24 shrink-0">{lv}</span>
                          <div className="flex-1 h-2 rounded-full bg-white overflow-hidden">
                            <div className="h-full rounded-full bg-ink transition-[width] duration-500" style={{ width: `${Math.round(v * 100)}%` }} />
                          </div>
                          <span className="text-xs text-muted w-9 text-right">{Math.round(v * 100)}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {selected.prerequisites?.length > 0 && (
                  <p className="text-[13px] text-ink-soft mt-5 flex flex-wrap items-center gap-1.5">
                    Builds on
                    {selected.prerequisites.map((p) => (
                      <span key={`${p.skill}-${p.level}`} className="inline-flex items-center gap-1.5 bg-white rounded-full pl-1 pr-2.5 py-0.5 font-semibold">
                        <SkillIcon name={p.skill} size={20} plain />{p.skill} · {p.level}
                      </span>
                    ))}
                  </p>
                )}
                {selectedSummary?.warnings?.length > 0 && (
                  <div className="mt-4 space-y-1.5">
                    {selectedSummary.warnings.map((w) => (
                      <p key={w} className="text-[13px] text-warm flex items-start gap-1.5">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />{w}
                      </p>
                    ))}
                  </div>
                )}
              </section>

              {selected.topics.map((topic) => {
                const ids = topic.subtopics.map((st) => st.id);
                const done = ids.filter((id) => answers[id]).length;
                return (
                  <Card key={topic.id} className="!p-0">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 border-b border-line">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-extrabold">{topic.level}</h3>
                        <span className="text-sm text-muted">{done} of {ids.length} marked</span>
                        {done === ids.length && ids.length > 0 && <CheckCircle2 size={16} className="text-go" />}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-muted mr-1">Mark all as</span>
                        {OPTIONS.map((o) => (
                          <button key={o.value} onClick={() => setMany(ids, o.value)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-md border border-line hover:border-ink">
                            {o.label}
                          </button>
                        ))}
                        <button onClick={() => setMany(ids, null)} className="text-xs font-semibold px-2 py-1 text-muted hover:text-ink">Clear</button>
                      </div>
                    </div>
                    <ul>
                      {topic.subtopics.map((st) => (
                        <li key={st.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-3.5 border-b border-line-soft last:border-0">
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold">{st.name}</p>
                            <p className="text-xs text-muted mt-0.5">Difficulty {st.difficulty}/5 · Importance {st.importance}/5</p>
                          </div>
                          <div className="flex gap-1.5 shrink-0" role="group" aria-label={`Your answer for ${st.name}`}>
                            {OPTIONS.map((o) => {
                              const Icon = o.icon;
                              const on = answers[st.id] === o.value;
                              return (
                                <button key={o.value} onClick={() => toggle(st.id, o.value)} aria-pressed={on}
                                  className={`inline-flex items-center gap-1.5 text-[13px] font-semibold px-3 py-1.5 rounded-lg border transition-colors ${on ? o.active : "border-line text-ink-soft hover:border-ink/50"}`}>
                                  <Icon size={14} />{o.label}
                                </button>
                              );
                            })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}

              <Notice>
                Your answers are self-reported. The level shown is an estimate from your answers, weighted by
                difficulty, importance and prerequisites. It isn&apos;t a verified test result.
              </Notice>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SaveIndicator({ state }) {
  const map = {
    saved: { text: "All changes saved", cls: "text-go" },
    pending: { text: "Saving soon...", cls: "text-muted" },
    saving: { text: "Saving...", cls: "text-muted" },
    error: { text: "Couldn't save. Check your connection.", cls: "text-hot" },
  };
  const s = map[state] || map.saved;
  return <span className={`self-center text-sm font-semibold mr-2 ${s.cls}`}>{s.text}</span>;
}
