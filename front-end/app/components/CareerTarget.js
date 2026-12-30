"use client";

import { useEffect, useState } from "react";
import { Target, ExternalLink, Loader2, Check } from "lucide-react";
import { api } from "../lib/api";
import { PageHeader, Card, Button, Pill, Loading, ErrorBox, Notice } from "./ui";
import SkillIcon from "./SkillIcon";

const IMPORTANCE_TONE = { core: "pink", important: "blue", optional: "gray" };
const IMPORTANCE_LABEL = { core: "Core", important: "Important", optional: "Optional" };

export default function CareerTarget({ onChanged, goTo }) {
  const [roles, setRoles] = useState([]);
  const [target, setTarget] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api("/api/roles"), api("/api/target")])
      .then(([roleData, targetData]) => {
        setRoles(roleData);
        setTarget(targetData);
        setSelected(targetData?.role?.slug || roleData[0]?.slug);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const choose = async (slug) => {
    setSaving(true);
    setError("");
    try {
      const data = await api("/api/target", { method: "PUT", body: { role_slug: slug } });
      setTarget(data);
      onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading text="Loading roles..." />;
  const role = roles.find((r) => r.slug === selected);
  const isTarget = target?.role?.slug === role?.slug;

  return (
    <div>
      <PageHeader title="Choose your target role"
        description="Each role lists the skills it needs and how deep you need to go. Requirements are based on O*NET occupation data.">
        {target && <Button onClick={() => goTo?.("Skill Gap Analysis")}>Find my gaps for {target.role.name}</Button>}
      </PageHeader>

      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      {/* Role tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        {roles.map((r) => {
          const active = r.slug === selected;
          const mine = target?.role?.slug === r.slug;
          return (
            <button key={r.slug} onClick={() => setSelected(r.slug)} aria-pressed={active}
              className={`text-left rounded-2xl p-4 border-2 transition-colors ${active ? "border-ink bg-sun-soft" : "border-line bg-white hover:border-ink/30"}`}>
              <div className="flex -space-x-2.5 mb-3">
                {r.requirements.slice(0, 3).map((q) => <SkillIcon key={q.skill_id} name={q.skill} size={36} className="ring-2 ring-white" />)}
              </div>
              <p className="text-[15px] font-bold leading-snug">{r.name}</p>
              <p className="text-xs text-muted mt-1">{r.requirements.length} skills · {r.required_subtopics} concepts</p>
              {mine && <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-go"><Check size={13} /> Your target</span>}
            </button>
          );
        })}
      </div>

      {role && (
        <Card className="!p-0 overflow-hidden">
          <div className="p-6 md:p-7 border-b border-line flex flex-col md:flex-row md:items-start justify-between gap-5">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight">{role.name}</h2>
              <p className="text-[15px] text-muted mt-2 leading-relaxed">{role.description}</p>
              <div className="flex flex-wrap gap-2 mt-4">
                {role.onet.map((o) => (
                  <a key={o.code} href={o.url} target="_blank" rel="noopener noreferrer" title={o.note}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-line-soft text-ink-soft hover:bg-sun-soft">
                    O*NET {o.code} · {o.title} <ExternalLink size={11} />
                  </a>
                ))}
                {role.esco?.search_label && (
                  <a href="https://esco.ec.europa.eu/en/classification/occupation_main" target="_blank" rel="noopener noreferrer" title={role.esco.note}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-line-soft text-ink-soft hover:bg-sun-soft">
                    ESCO: {role.esco.search_label} <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </div>
            <Button variant={isTarget ? "ghost" : "primary"} onClick={() => choose(role.slug)} disabled={saving || isTarget} className="shrink-0">
              {saving ? <Loader2 size={15} className="animate-spin" /> : isTarget ? <Check size={15} /> : <Target size={15} />}
              {isTarget ? "This is your target" : "Set as my target role"}
            </Button>
          </div>

          <div className="p-6 md:p-7">
            <h3 className="text-base font-bold mb-4">Skills this role needs</h3>
            <ul className="grid md:grid-cols-2 gap-3">
              {role.requirements.map((req) => (
                <li key={req.skill_id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  <SkillIcon name={req.skill} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{req.skill}</p>
                    <p className="text-xs text-muted">{req.subtopic_count} concepts · up to {req.target_level}</p>
                  </div>
                  <Pill tone={IMPORTANCE_TONE[req.importance]}>{IMPORTANCE_LABEL[req.importance] || req.importance}</Pill>
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <Notice>
                &ldquo;Up to Intermediate&rdquo; means the role needs that skill&apos;s Fundamentals and Intermediate concepts.
                Core skills count most in your gap analysis, optional ones least.
              </Notice>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
