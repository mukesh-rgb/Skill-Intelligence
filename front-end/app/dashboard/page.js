"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Brand from "../components/Brand";
import SkillIcon from "../components/SkillIcon";
import ResumeIntelligence from "../components/ResumeIntelligence";
import SkillAssessment from "../components/SkillAssessment";
import CareerTarget from "../components/CareerTarget";
import GapAnalysis from "../components/GapAnalysis";
import LearningPathway from "../components/LearningPathway";
import LearningProgress from "../components/LearningProgress";
import AdminPanel from "../components/AdminPanel";
import { Ring, coverageColor } from "../components/ui";
import CourseCard from "../components/CourseCard";
import { api } from "../lib/api";
import {
  Home,
  FileText,
  ListChecks,
  Target,
  Activity,
  BookOpen,
  TrendingUp,
  Shield,
  LogOut,
  Search,
  ChevronDown,
  Loader2,
  Check,
} from "lucide-react";

// Plain names users understand; `id` stays the same as before so links keep working.
const NAV = [
  { id: "Overview", label: "Home", icon: Home },
  { id: "Resume Intelligence", label: "Resume", icon: FileText },
  { id: "Skill Assessment", label: "My skills", icon: ListChecks },
  { id: "Career Target", label: "Target role", icon: Target },
  { id: "Skill Gap Analysis", label: "Skill gaps", icon: Activity },
  { id: "Learning Pathway", label: "Courses", icon: BookOpen },
  { id: "Learning Progress", label: "Progress", icon: TrendingUp },
];
const ADMIN_NAV = { id: "Admin", label: "Admin", icon: Shield };

const CARD_COLORS = ["#1F4E79", "#E4572E", "#24963F", "#5B3CC4", "#0E7C86", "#B26A00"];

export default function Dashboard() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [notice, setNotice] = useState("");
  const [overview, setOverview] = useState(null);
  const [report, setReport] = useState(null);
  const [pathway, setPathway] = useState(null);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const clearSession = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
  };

  const handleLogout = useCallback(() => {
    clearSession();
    router.replace("/");
  }, [router]);

  const refreshOverview = useCallback(() => {
    api("/api/overview")
      .then((data) => {
        setOverview(data);
        if (data?.gap) {
          api("/api/gap/latest").then(setReport).catch(() => {});
          api("/api/pathway").then(setPathway).catch(() => {});
        } else {
          setReport(null);
          setPathway(null);
        }
      })
      .catch(() => {});
  }, []);

  // Check the saved token with the backend before showing anything
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/");
      return;
    }
    api("/api/auth/me")
      .then((data) => {
        setUser(data);
        localStorage.setItem("user", JSON.stringify(data));
        setAuthChecked(true);
        refreshOverview();
      })
      .catch((error) => {
        if (error.status === 401) {
          clearSession();
          router.replace("/");
          return;
        }
        try {
          setUser(JSON.parse(localStorage.getItem("user") || "null"));
        } catch {
          setUser(null);
        }
        setNotice("Can't reach the server. Showing your saved profile.");
        setAuthChecked(true);
      });
  }, [router, refreshOverview]);

  // Any API call that gets 401 signs the user out
  useEffect(() => {
    const onExpired = () => handleLogout();
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [handleLogout]);

  // Close the account menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const goTo = useCallback((id) => {
    setMenuOpen(false);
    setActivePage(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const navItems = overview?.is_admin ? [...NAV, ADMIN_NAV] : NAV;

  const onSearch = (e) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const page = navItems.find((n) => n.label.toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
    const skill = report?.skills?.find((s) => s.skill.toLowerCase().includes(q));
    if (page) goTo(page.id);
    else if (skill) goTo("Skill Gap Analysis");
    else {
      setNotice(`Nothing matches "${search}". Try a page name like "Courses" or a skill in your target role.`);
      return;
    }
    setSearch("");
  };

  if (!authChecked) {
    return (
      <main className="min-h-screen bg-sun flex flex-col items-center justify-center gap-5">
        <Brand size="lg" />
        <p className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
          <Loader2 size={16} className="animate-spin" />
          Checking your session
        </p>
      </main>
    );
  }

  const steps = [
    { id: "Resume Intelligence", label: "Upload your resume", done: !!overview?.resume },
    { id: "Skill Assessment", label: "Mark the skills you know", done: (overview?.assessment?.answered || 0) > 0 },
    { id: "Career Target", label: "Choose a target role", done: !!overview?.target },
    { id: "Skill Gap Analysis", label: "Find your skill gaps", done: !!overview?.gap },
    { id: "Learning Pathway", label: "Add courses to your plan", done: (overview?.learning?.courses || 0) > 0 },
    { id: "Learning Progress", label: "Learn, then reassess", done: (overview?.learning?.completed || 0) > 0 },
  ];
  const nextStep = steps.find((s) => !s.done);
  const firstName = user?.full_name?.split(" ")[0] || "there";
  const pageProps = { goTo, onChanged: refreshOverview, notify: setNotice };

  return (
    <main className="min-h-screen bg-white text-ink">
      {/* TOAST */}
      {notice && (
        <div role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-3 rounded-xl bg-ink text-white text-sm font-medium shadow-lift max-w-[92vw]">
          {notice}
        </div>
      )}

      {/* TOP BAR */}
      <header className="bg-sun sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-[68px] flex items-center gap-3 sm:gap-5">
          <button onClick={() => goTo("Overview")} aria-label="Home" className="shrink-0">
            <Brand size="sm" className="sm:text-[22px]" />
          </button>

          <form onSubmit={onSearch}
            className="hidden md:flex flex-1 max-w-[620px] items-stretch bg-white rounded-xl shadow-card overflow-hidden">
            <button type="button" onClick={() => goTo("Career Target")}
              className="flex items-center gap-1.5 px-4 text-sm font-bold text-ink border-r border-line hover:bg-sun-wash whitespace-nowrap max-w-[220px]"
              title="Change your target role">
              <Target size={15} className="shrink-0" />
              <span className="truncate">{overview?.target?.name || "Pick a role"}</span>
              <ChevronDown size={15} className="shrink-0 text-muted" />
            </button>
            <label className="flex flex-1 items-center gap-2 px-4">
              <Search size={16} className="text-faint shrink-0" />
              <span className="sr-only">Search</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search a page or a skill"
                className="w-full py-3 text-sm bg-transparent outline-none placeholder:text-faint" />
            </label>
          </form>

          <div className="ml-auto relative" ref={menuRef}>
            <button onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-haspopup="menu"
              className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-sun-deep/40">
              <span className="w-9 h-9 rounded-full bg-ink text-sun flex items-center justify-center font-extrabold text-sm">
                {user?.full_name?.charAt(0)?.toUpperCase() || "S"}
              </span>
              <span className="hidden sm:block text-sm font-bold max-w-[140px] truncate">{firstName}</span>
              <ChevronDown size={15} className="hidden sm:block" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 mt-2 w-64 rounded-xl bg-white shadow-lift border border-line p-2">
                <div className="px-3 py-2.5 border-b border-line-soft mb-1">
                  <p className="text-sm font-bold truncate">{user?.full_name || "Student"}</p>
                  <p className="text-xs text-muted truncate">{user?.email}</p>
                </div>
                <button role="menuitem" onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-hot hover:bg-hot-soft">
                  <LogOut size={16} /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile search */}
        <form onSubmit={onSearch} className="md:hidden px-4 pb-3">
          <label className="flex items-center gap-2 bg-white rounded-xl px-3 shadow-card">
            <Search size={16} className="text-faint" />
            <span className="sr-only">Search</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a page or a skill"
              className="w-full py-2.5 text-sm bg-transparent outline-none placeholder:text-faint" />
          </label>
        </form>
      </header>

      {/* PAGE TABS */}
      <nav className="border-b border-line bg-white sticky top-[68px] z-30 max-md:top-[118px]" aria-label="Sections">
        <div className="max-w-[1200px] mx-auto px-2 sm:px-4 flex gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const done = steps.find((s) => s.id === item.id)?.done;
            return (
              <button key={item.id} onClick={() => goTo(item.id)} aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-2 px-3 sm:px-4 py-3.5 text-sm whitespace-nowrap transition-colors ${active ? "font-bold text-ink" : "font-medium text-muted hover:text-ink"}`}>
                <span className={`w-7 h-7 rounded-full flex items-center justify-center ${active ? "bg-sun" : "bg-line-soft"}`}>
                  <Icon size={15} />
                </span>
                {item.label}
                {done && !active && <Check size={14} className="text-go" aria-label="done" />}
                {active && <span className="absolute left-3 right-3 bottom-0 h-[3px] rounded-t bg-ink" />}
              </button>
            );
          })}
        </div>
      </nav>

      {/* PAGE BODY */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 md:py-10">
        {activePage === "Resume Intelligence" && (
          <ResumeIntelligence onUnauthorized={handleLogout} onAnalyzed={refreshOverview} />
        )}
        {activePage === "Skill Assessment" && <SkillAssessment {...pageProps} />}
        {activePage === "Career Target" && <CareerTarget {...pageProps} />}
        {activePage === "Skill Gap Analysis" && <GapAnalysis {...pageProps} />}
        {activePage === "Learning Pathway" && <LearningPathway {...pageProps} />}
        {activePage === "Learning Progress" && <LearningProgress {...pageProps} />}
        {activePage === "Admin" && overview?.is_admin && <AdminPanel notify={setNotice} />}

        {activePage === "Overview" && (
          <HomePage
            firstName={firstName}
            overview={overview}
            report={report}
            pathway={pathway}
            steps={steps}
            nextStep={nextStep}
            goTo={goTo}
          />
        )}

        <footer className="mt-14 pt-6 border-t border-line flex flex-col sm:flex-row justify-between gap-2 text-xs text-muted">
          <p>© 2026 Skill Intelligence</p>
          <p>Knowledge levels are self-reported. Finishing a course doesn&apos;t verify proficiency.</p>
        </footer>
      </div>
    </main>
  );
}

function HomePage({ firstName, overview, report, pathway, steps, nextStep, goTo }) {
  const gap = overview?.gap;
  const target = overview?.target?.name;
  const doneCount = steps.filter((s) => s.done).length;
  const courses = pathway?.pathway?.length ? pathway.pathway : pathway?.ranked || [];

  return (
    <>
      <h1 className="text-[28px] md:text-[34px] font-extrabold tracking-tight">Hi {firstName}</h1>
      <p className="text-muted text-[15px] mt-1">
        {target ? `Working towards ${target}.` : "Let's find out which skills you need for the job you want."}
      </p>

      {/* HERO: where you stand + next step */}
      <section className="mt-7 rounded-3xl bg-sun-soft border border-sun/70 p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
        {gap ? (
          <Ring value={gap.coverage} size={124} sublabel="known" />
        ) : (
          <div className="w-[124px] h-[124px] rounded-full bg-sun flex flex-col items-center justify-center shrink-0">
            <span className="text-3xl font-extrabold">{doneCount}/6</span>
            <span className="text-xs font-semibold text-ink-soft">steps done</span>
          </div>
        )}
        <div className="flex-1">
          {gap ? (
            <>
              <h2 className="text-2xl md:text-[28px] leading-tight font-extrabold tracking-tight">
                You know {Math.round(gap.coverage * 100)}% of what a {target} needs
              </h2>
              <p className="mt-2 text-ink-soft text-[15px]">
                {gap.gap_count} concepts left to learn, {gap.high_priority} of them high priority. Based on what you marked as known.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-2xl md:text-[28px] leading-tight font-extrabold tracking-tight">
                {nextStep ? nextStep.label : "You're all set"}
              </h2>
              <p className="mt-2 text-ink-soft text-[15px]">
                {nextStep
                  ? "Finish the steps below and we'll show the skills you're missing and the courses that teach them."
                  : "Keep learning and reassess your skills to see your progress."}
              </p>
            </>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {nextStep && (
              <button onClick={() => goTo(nextStep.id)}
                className="rounded-lg bg-ink text-white px-5 py-3 text-sm font-bold hover:bg-ink-soft">
                {nextStep.label}
              </button>
            )}
            {gap && (
              <button onClick={() => goTo("Skill Gap Analysis")}
                className="rounded-lg bg-white border border-ink/15 px-5 py-3 text-sm font-bold hover:border-ink">
                See my skill gaps
              </button>
            )}
          </div>
        </div>
      </section>

      {/* SKILLS FOR THE TARGET ROLE */}
      {report?.skills?.length > 0 && (
        <section className="mt-12">
          <SectionHead title={`Skills for ${target}`} action="See gaps" onAction={() => goTo("Skill Gap Analysis")} />
          <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
            {report.skills.map((s) => (
              <button key={s.skill_id} onClick={() => goTo("Skill Gap Analysis")}
                className="w-[104px] shrink-0 text-center group">
                <span className="relative mx-auto block w-[84px] h-[84px]">
                  <SkillRing value={s.coverage} />
                  <span className="absolute inset-[7px] rounded-full bg-sun-wash flex items-center justify-center group-hover:bg-sun-soft">
                    <SkillIcon name={s.skill} size={50} />
                  </span>
                </span>
                <span className="mt-2 block text-[13px] font-bold leading-tight line-clamp-2 min-h-[2lh]">{s.skill}</span>
                <span className="block text-xs text-muted">{Math.round(s.coverage * 100)}% known</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* STEPS — this is a real sequence, so the numbers mean something */}
      <section className="mt-12">
        <SectionHead title="Your steps" note={`${doneCount} of ${steps.length} done`} />
        <ol className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {steps.map((s, i) => {
            const isNext = s === nextStep;
            return (
              <li key={s.id}>
                <button onClick={() => goTo(s.id)}
                  className={`w-full h-full flex flex-col items-start text-left rounded-2xl p-4 border transition-colors ${isNext ? "border-ink bg-white shadow-card" : s.done ? "border-transparent bg-go-soft" : "border-line bg-white hover:border-ink/40"}`}>
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-extrabold ${s.done ? "bg-go text-white" : isNext ? "bg-sun text-ink" : "bg-line-soft text-muted"}`}>
                    {s.done ? <Check size={16} /> : i + 1}
                  </span>
                  <span className={`mt-3 block text-sm leading-snug ${isNext ? "font-bold" : "font-semibold"} ${s.done ? "text-go" : "text-ink"}`}>{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* COURSES */}
      {courses.length > 0 && (
        <section className="mt-12">
          <SectionHead title="Top courses for your gaps" action="See all courses" onAction={() => goTo("Learning Pathway")} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.slice(0, 6).map((c, i) => (
              <CourseCard key={c.course_id} course={c} color={CARD_COLORS[i % CARD_COLORS.length]} onOpen={() => goTo("Learning Pathway")} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function SectionHead({ title, note, action, onAction }) {
  return (
    <div className="flex items-baseline justify-between gap-4 mb-5">
      <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">{title}</h2>
      {note && <span className="text-sm text-muted">{note}</span>}
      {action && (
        <button onClick={onAction} className="text-sm font-bold text-ink underline decoration-sun decoration-[3px] underline-offset-4 hover:decoration-ink">
          {action}
        </button>
      )}
    </div>
  );
}

function SkillRing({ value }) {
  const size = 84, stroke = 4, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#EFEFEF" strokeWidth={stroke} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke={coverageColor(value)} strokeWidth={stroke} fill="none"
        strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} />
    </svg>
  );
}
