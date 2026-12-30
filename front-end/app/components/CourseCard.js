"use client";

// Course card in the style of a food-delivery restaurant card:
// coloured photo area with the skill logos, a "fixes N gaps" tag and a green match score.

import SkillIcon from "./SkillIcon";

export const DURATION = { short: "Under 10 hrs", medium: "10–40 hrs", long: "40+ hrs" };
export const COST = { free: "Free", freemium: "Free to learn", paid: "Paid" };

export default function CourseCard({ course, color, onOpen }) {
  const skills = [...new Set((course.covers || []).map((x) => x.skill))];
  const gaps = course.covers?.length || 0;
  return (
    <button onClick={onOpen} className="w-full h-full flex flex-col text-left rounded-2xl overflow-hidden bg-white border border-line shadow-card hover:shadow-lift transition-shadow">
      <div className="h-[116px] w-full shrink-0 relative flex items-center justify-center" style={{ background: color }}>
        <div className="flex -space-x-3">
          {skills.slice(0, 3).map((s) => <SkillIcon key={s} name={s} size={58} className="ring-4 ring-white/25" />)}
        </div>
        {gaps > 0 && (
          <span className="absolute left-0 bottom-3 bg-tag text-white text-xs font-bold pl-3 pr-2.5 py-1 rounded-r-md">
            Fixes {gaps} {gaps === 1 ? "gap" : "gaps"}
          </span>
        )}
      </div>
      <div className="p-4 w-full">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-[15px] leading-snug line-clamp-2">{course.title}</h3>
          <span className="shrink-0 bg-go text-white text-xs font-bold px-1.5 py-0.5 rounded-md" title="Match score for your gaps">
            {Math.round((course.score || 0) * 100)}
          </span>
        </div>
        <div className="mt-2 flex justify-between gap-3 text-[13px] text-muted">
          <span className="truncate">{course.provider} · {COST[course.cost] || course.cost}</span>
          <span className="shrink-0">{DURATION[course.duration] || course.duration}</span>
        </div>
      </div>
    </button>
  );
}
