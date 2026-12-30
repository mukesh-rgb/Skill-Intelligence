"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Loader2, RefreshCw, Target, FileText } from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Card, Button, Pill, ProgressBar, Ring, Loading, ErrorBox, Notice, Empty, TIER_TONE, coverageColor } from "./ui";
import SkillIcon from "./SkillIcon";

const STATUS_TONE = { Covered: "emerald", "Partially covered": "amber", Gap: "pink" };
const IMPORTANCE_LABEL = { core: "Core", important: "Important", optional: "Optional" };

export default function GapAnalysis({ goTo, onChanged }) {
  const [report, setReport] = useState(null);
  const [target, setTarget] = useState(undefined);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [tier, setTier] = useState("All");
  const [skillFilter, setSkillFilter] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const load = () =>
    Promise.all([api("/api/target"), api("/api/gap/latest"), api("/api/gap/history")])
      .then(([t, r, h]) => { setTarget(t); setReport(r); setHistory(h); })
      .catch((e) => setError(e.message));

  useEffect(() => { load().finally(() => setLoading(false)); }, []);

  const run = async () => {
    setRunning(true);
    setError("");
    try {
      const r = await api("/api/gap/analyze", { method: "POST", body: {} });
      setReport(r);
      setHistory(await api("/api/gap/history"));
      onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  };

  const gaps = useMemo(() => (report?.gaps || []).filter((g) =>
    (tier === "All" || g.tier === tier) && (!skillFilter || g.skill === skillFilter)), [report, tier, skillFilter]);
  const stale = report && target && report.role?.slug !== target.role?.slug;

  if (loading) return <Loading text="Loading your skill gaps..." />;

  if (!target) {
    return (
      <div>
        <PageHeader title="Find your skill gaps" />
        <Empty icon={Target} title="Choose a target role first"
          text="Your gaps are worked out by comparing what you know with what one specific role needs."
          action={<Button onClick={() => goTo?.("Career Target")}>Choose a target role</Button>} />
      </div>
    );
  }

  const s = report?.summary;
  const tierCount = (t) => (report?.gaps || []).filter((g) => (t === "All" || g.tier === t) && (!skillFilter || g.skill === skillFilter)).length;

  return (
    <div>
      <PageHeader title={`Your skill gaps for ${target.role.name}`}
        description="Each missing concept is ranked by how important its skill is for the role, how basic it is, and how many other topics it unlocks.">
        <Button onClick={run} disabled={running}>
          {running ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          {report ? "Update my gaps" : "Find my gaps"}
        </Button>
      </PageHeader>

      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      {!report ? (
        <Empty icon={Activity} title="No gap report yet"
          text="Mark the skills you know first, then find your gaps. Concepts you haven't marked count as gaps."
          action={<div className="flex flex-wrap justify-center gap-2">
            <Button variant="ghost" onClick={() => goTo?.("Skill Assessment")}>Mark my skills</Button>
            <Button onClick={run} disabled={running}>Find my gaps</Button>
          </div>} />
      ) : (
        <>
          {stale && <div className="mb-5"><Notice>These gaps are for {report.role.name}. Press &ldquo;Update my gaps&rdquo; to see them for your new target.</Notice></div>}

          {/* SUMMARY BAND */}
          <section className="rounded-3xl bg-sun-soft border border-sun/70 p-6 md:p-7 flex flex-col md:flex-row gap-7 md:items-center mb-10">
            <Ring value={s.coverage} size={132} sublabel="known" />
            <div className="flex-1">
              <p className="text-xl md:text-2xl font-extrabold tracking-tight">
                {s.gap_count} concepts to learn, {s.high_priority} high priority
              </p>
              <p className="text-sm text-ink-soft mt-1.5">
                Out of {s.required_subtopics} concepts a {report.role.name} needs. &ldquo;Not sure&rdquo; counts as half known.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5">
                <Stat label="Known" value={s.met} color="text-go" />
                <Stat label="Not sure" value={s.partial} color="text-warm" />
                <Stat label="Not learned" value={s.missing} color="text-hot" />
                <Stat label="Not marked yet" value={s.not_assessed} color="text-muted" />
              </div>
              {s.assessed_ratio < 0.6 && (
                <p className="text-sm text-ink-soft mt-4">
                  You&apos;ve marked only {Math.round(s.assessed_ratio * 100)}% of these concepts.{" "}
                  <button className="font-bold underline decoration-ink/40 underline-offset-2" onClick={() => goTo?.("Skill Assessment")}>Mark the rest</button>{" "}
                  for more accurate gaps.
                </p>
              )}
            </div>
          </section>

          {/* SKILLS */}
          <section className="mb-10">
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">By skill</h2>
              {skillFilter && <button onClick={() => setSkillFilter(null)} className="text-sm font-bold underline decoration-sun decoration-[3px] underline-offset-4">Show all skills</button>}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {report.skills.map((sk) => {
                const active = skillFilter === sk.skill;
                return (
                  <button key={sk.skill_id} onClick={() => { setSkillFilter(active ? null : sk.skill); setShowAll(false); }}
                    aria-pressed={active}
                    className={`text-left rounded-2xl border-2 p-4 transition-colors ${active ? "border-ink bg-sun-wash" : "border-line bg-white hover:border-ink/30"}`}>
                    <div className="flex items-center gap-3">
                      <SkillIcon name={sk.skill} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate flex items-center gap-1.5">
                          {sk.skill}
                          {sk.on_resume && <FileText size={13} className="text-muted shrink-0" aria-label="On your resume" />}
                        </p>
                        <p className="text-xs text-muted">{IMPORTANCE_LABEL[sk.importance]} · up to {sk.target_level}</p>
                      </div>
                      <span className="text-lg font-extrabold" style={{ color: coverageColor(sk.coverage) }}>{Math.round(sk.coverage * 100)}%</span>
                    </div>
                    <ProgressBar value={sk.coverage} className="mt-3" tone={sk.coverage >= 0.7 ? "emerald" : sk.coverage >= 0.4 ? "amber" : "pink"} />
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <Pill tone={STATUS_TONE[sk.status]}>{sk.status}</Pill>
                      <span className="text-muted">{sk.gap_count} gaps{sk.high_priority_gaps ? `, ${sk.high_priority_gaps} high` : ""}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8">
            {/* GAP LIST */}
            <section className="lg:col-span-7">
              <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-4">
                {skillFilter ? `${skillFilter} gaps` : "What to learn"}
              </h2>
              <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar">
                {["All", "High", "Medium", "Low"].map((t) => (
                  <button key={t} onClick={() => setTier(t)} aria-pressed={tier === t}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm transition-colors ${tier === t ? "border-ink bg-ink text-white font-bold" : "border-line bg-white text-ink-soft hover:border-ink/40"}`}>
                    {t === "All" ? "All" : `${t} priority`} <span className={tier === t ? "text-sun" : "text-faint"}>{tierCount(t)}</span>
                  </button>
                ))}
              </div>
              <Card className="!p-0">
                <ul>
                  {(showAll ? gaps : gaps.slice(0, 15)).map((g) => (
                    <li key={g.subtopic_id} className="px-5 py-4 border-b border-line-soft last:border-0">
                      <div className="flex items-start gap-3">
                        <SkillIcon name={g.skill} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[15px] font-bold">{g.subtopic}</p>
                              <p className="text-xs text-muted mt-0.5">{g.skill} · {g.level}</p>
                            </div>
                            <Pill tone={TIER_TONE[g.tier]} title={`Priority score ${g.priority}`}>{g.tier}</Pill>
                          </div>
                          {g.reasons?.length > 0 && (
                            <p className="text-xs text-muted mt-2 leading-relaxed">{g.reasons.join(". ")}.</p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                  {gaps.length === 0 && <li className="px-5 py-6 text-sm text-muted">No gaps here. Try another filter.</li>}
                </ul>
              </Card>
              {gaps.length > 15 && (
                <button onClick={() => setShowAll(!showAll)} className="mt-4 text-sm font-bold underline decoration-sun decoration-[3px] underline-offset-4">
                  {showAll ? "Show fewer" : `Show all ${gaps.length}`}
                </button>
              )}
            </section>

            {/* LEARNING ORDER */}
            <section className="lg:col-span-5">
              <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-1">Learn in this order</h2>
              <p className="text-sm text-muted mb-4">Basics come before the topics that need them.</p>
              <Card>
                <ol className="space-y-0">
                  {report.learning_order.map((step, i) => (
                    <li key={step.topic_id} className="relative flex gap-4 pb-5 last:pb-0">
                      {i < report.learning_order.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-[2px] bg-line" aria-hidden="true" />}
                      <span className={`relative z-10 w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm font-extrabold ${i === 0 ? "bg-sun text-ink" : "bg-line-soft text-ink-soft"}`}>
                        {step.step}
                      </span>
                      <div className="min-w-0 pt-1">
                        <p className="text-sm font-bold">{step.skill} <span className="font-medium text-muted">· {step.level}</span></p>
                        <p className="text-xs text-muted mt-1 leading-relaxed">
                          {step.subtopics.slice(0, 4).join(", ")}{step.subtopics.length > 4 ? ` and ${step.subtopics.length - 4} more` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
                <Button onClick={() => goTo?.("Learning Pathway")} className="w-full mt-6">See courses for these gaps</Button>
              </Card>
            </section>
          </div>

          {history.length > 1 && (
            <section className="mb-8">
              <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-4">How your coverage changed</h2>
              <Card>
                <div className="flex items-end gap-2 h-36">
                  {history.slice(-12).map((h) => (
                    <div key={h.id} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${h.role}: ${Math.round(h.coverage * 100)}%`}>
                      <span className="text-[11px] font-bold">{Math.round(h.coverage * 100)}%</span>
                      <div className="w-full max-w-[44px] rounded-t-md bg-sun-deep" style={{ height: `${Math.max(4, h.coverage * 100)}%` }} />
                      <span className="text-[11px] text-muted">{h.created_at ? new Date(h.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          )}

          <Notice>{report.disclaimer}</Notice>
          <p className="text-xs text-faint mt-3">
            Updated {new Date(report.created_at || report.generated_at).toLocaleString()} · Method: {report.method}
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div className="rounded-xl bg-white px-4 py-3">
      <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
      <p className="text-xs text-muted mt-0.5">{label}</p>
    </div>
  );
}
