"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Plus, Check, Loader2, Activity, ChevronDown } from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Button, Pill, Loading, ErrorBox, Notice, Empty, TIER_TONE } from "./ui";
import SkillIcon from "./SkillIcon";
import { DURATION, COST } from "./CourseCard";

const EVIDENCE = { official: "Official docs", university: "University", expert: "Expert-led", platform: "Hands-on platform", community: "Community" };
const STATUS = { planned: "In my plan", in_progress: "In progress", completed: "Completed" };
const CARD_COLORS = ["#1F4E79", "#E4572E", "#24963F", "#5B3CC4", "#0E7C86", "#B26A00"];

const FILTERS = [
  { id: "high", label: "Fixes high-priority gaps", test: (c) => c.covers.some((g) => g.tier === "High") },
  { id: "free", label: "Free", test: (c) => c.cost === "free" },
  { id: "short", label: "Under 10 hrs", test: (c) => c.duration === "short" },
  { id: "beginner", label: "Beginner", test: (c) => c.level === "Beginner" },
  { id: "official", label: "Official or university", test: (c) => c.evidence === "official" || c.evidence === "university" },
];

export default function LearningPathway({ goTo, onChanged }) {
  const [data, setData] = useState(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [filters, setFilters] = useState([]);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    api("/api/pathway").then(setData).catch((e) => { setError(e.message); setData(null); });
  }, []);

  const enroll = async (courseId) => {
    setBusy(courseId);
    try {
      const e = await api("/api/enrollments", { method: "POST", body: { course_id: courseId } });
      const mark = (list) => list.map((c) => (c.course_id === courseId ? { ...c, enrollment_status: e.status } : c));
      setData((d) => ({ ...d, pathway: mark(d.pathway), ranked: mark(d.ranked) }));
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const apply = useMemo(() => (list) => list.filter((c) =>
    filters.every((id) => FILTERS.find((f) => f.id === id).test(c))), [filters]);

  if (data === undefined) return <Loading text="Finding courses for your gaps..." />;

  if (!data) {
    return (
      <div>
        <PageHeader title="Courses for your gaps" />
        {error && <div className="mb-5"><ErrorBox message={error} /></div>}
        <Empty icon={Activity} title="Find your skill gaps first"
          text="Courses are picked from the gaps in your latest report, so every course teaches something you actually need."
          action={<Button onClick={() => goTo?.("Skill Gap Analysis")}>Find my skill gaps</Button>} />
      </div>
    );
  }

  const extra = data.ranked.filter((r) => !data.pathway.some((p) => p.course_id === r.course_id));
  const plan = apply(data.pathway);
  const others = apply(extra);
  const toggle = (id) => setFilters((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  return (
    <div>
      <PageHeader title={`Courses for ${data.role.name}`}
        description={`${data.pathway.length} courses that together cover ${Math.round(data.coverage_of_gaps * 100)}% of your gap priority, in the order you should take them.`}>
        <Button variant="ghost" onClick={() => goTo?.("Learning Progress")}>Track my progress</Button>
      </PageHeader>

      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar mb-7 pb-1">
        {FILTERS.map((f) => {
          const on = filters.includes(f.id);
          return (
            <button key={f.id} onClick={() => toggle(f.id)} aria-pressed={on}
              className={`shrink-0 rounded-lg border px-3.5 py-2 text-sm transition-colors ${on ? "border-ink bg-sun font-bold" : "border-line bg-white text-ink-soft hover:border-ink/40 shadow-card"}`}>
              {f.label}
            </button>
          );
        })}
        {filters.length > 0 && (
          <button onClick={() => setFilters([])} className="shrink-0 px-2 text-sm font-bold underline underline-offset-4">Clear</button>
        )}
      </div>

      <h2 className="text-xl md:text-2xl font-extrabold tracking-tight mb-4">Your plan</h2>
      {plan.length ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 mb-10">
          {plan.map((c, i) => (
            <PathwayCard key={c.course_id} course={c} color={CARD_COLORS[i % CARD_COLORS.length]}
              onEnroll={enroll} busy={busy === c.course_id} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted mb-10">No courses in your plan match these filters.</p>
      )}

      {extra.length > 0 && (
        <section className="mb-10">
          <button onClick={() => setShowMore(!showMore)} aria-expanded={showMore}
            className="flex items-center gap-2 text-xl md:text-2xl font-extrabold tracking-tight mb-4">
            More courses that match your gaps <span className="text-muted font-bold">{others.length}</span>
            <ChevronDown size={22} className={`transition-transform ${showMore ? "rotate-180" : ""}`} />
          </button>
          {showMore && (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
              {others.map((c, i) => (
                <PathwayCard key={c.course_id} course={c} color={CARD_COLORS[(i + 3) % CARD_COLORS.length]}
                  onEnroll={enroll} busy={busy === c.course_id} />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="space-y-3">
        {data.uncovered?.length > 0 && (
          <Notice tone="cyan">
            No course in the catalogue covers these yet: {data.uncovered.slice(0, 5).map((u) => u.subtopic).join(", ")}
            {data.uncovered.length > 5 ? ` and ${data.uncovered.length - 5} more` : ""}.
          </Notice>
        )}
        <Notice>
          Finishing a course doesn&apos;t prove you know the topic. After you finish one, mark the related concepts again in My skills.
        </Notice>
        <p className="text-xs text-faint">
          Courses are linked to concepts by expert curation plus AI matching ({data.mapping_method}), then picked to cover the most high-priority gaps with the fewest courses.
        </p>
      </div>
    </div>
  );
}

function PathwayCard({ course: c, color, onEnroll, busy }) {
  const [open, setOpen] = useState(false);
  const skills = [...new Set(c.covers.map((g) => g.skill))];
  const high = c.covers.filter((g) => g.tier === "High").length;

  return (
    <article className="rounded-2xl overflow-hidden bg-white border border-line shadow-card flex flex-col">
      <div className="h-[120px] relative flex items-center justify-center" style={{ background: color }}>
        <div className="flex -space-x-3">
          {skills.slice(0, 3).map((s) => <SkillIcon key={s} name={s} size={60} className="ring-4 ring-white/25" />)}
        </div>
        {c.order && (
          <span className="absolute top-3 right-3 bg-white text-ink text-xs font-extrabold px-2 py-1 rounded-md">
            Take {ordinal(c.order)}
          </span>
        )}
        <span className="absolute left-0 bottom-3 bg-tag text-white text-xs font-bold pl-3 pr-2.5 py-1 rounded-r-md">
          Fixes {c.covers.length} {c.covers.length === 1 ? "gap" : "gaps"}{high ? `, ${high} high` : ""}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-base leading-snug">{c.title}</h3>
          <span className="shrink-0 bg-go text-white text-xs font-bold px-1.5 py-0.5 rounded-md" title="Match score for your gaps">
            {Math.round(c.score * 100)}
          </span>
        </div>
        <div className="mt-1.5 flex justify-between gap-3 text-[13px] text-muted">
          <span className="truncate">{c.provider} · {COST[c.cost] || c.cost}</span>
          <span className="shrink-0">{DURATION[c.duration] || c.duration}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3">
          <Pill tone="gray">{c.level}</Pill>
          <Pill tone="gray">{EVIDENCE[c.evidence] || c.evidence}</Pill>
        </div>

        <button onClick={() => setOpen(!open)} aria-expanded={open}
          className="mt-3 self-start flex items-center gap-1 text-sm font-bold">
          Why this course <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="mt-2">
            <ul className="text-[13px] text-ink-soft space-y-1 leading-relaxed list-disc pl-4">
              {c.why.map((w) => <li key={w}>{w}</li>)}
            </ul>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {c.covers.slice(0, 8).map((g) => (
                <Pill key={g.subtopic_id} tone={TIER_TONE[g.tier]} title={`${g.skill} · ${g.level}`}>{g.subtopic}</Pill>
              ))}
              {c.covers.length > 8 && <Pill tone="gray">+{c.covers.length - 8} more</Pill>}
            </div>
          </div>
        )}

        <div className="mt-auto pt-4 grid grid-cols-2 gap-2">
          <a href={c.url} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2.5 text-[13px] font-bold hover:border-ink">
            Open course <ExternalLink size={13} />
          </a>
          {c.enrollment_status ? (
            <span className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-go-soft text-go px-3 py-2.5 text-[13px] font-bold">
              <Check size={14} />{STATUS[c.enrollment_status]}
            </span>
          ) : (
            <Button onClick={() => onEnroll(c.course_id)} disabled={busy} className="!px-3">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}Add to plan
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
