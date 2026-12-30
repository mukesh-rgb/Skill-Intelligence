"use client";

// Shared frame for the sign-in and create-account pages:
// a yellow story panel on the left and the form on the right.

import Brand from "./Brand";
import SkillIcon from "./SkillIcon";

const WALL = [
  "Python", "SQL", "Power BI", "Pandas",
  "React", "Microsoft Excel", "TensorFlow", "Docker",
  "NumPy", "Statistics", "Git", "AWS",
];

export default function AuthLayout({ children }) {
  return (
    <main className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-white">
      {/* Story panel */}
      <section className="bg-sun relative overflow-hidden px-6 py-8 sm:px-10 lg:px-14 lg:py-12 flex flex-col">
        <Brand />

        <div className="mt-10 lg:mt-auto max-w-lg">
          <h1 className="text-[34px] sm:text-[44px] leading-[1.05] font-extrabold tracking-tight text-ink">
            Know which skills you&apos;re missing for the job you want.
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-soft max-w-md">
            Upload your resume, pick a target role, and get courses for exactly the gaps you have.
          </p>
        </div>

        <div className="hidden sm:grid grid-cols-4 gap-4 mt-10 lg:mt-12 mb-2 max-w-md" aria-hidden="true">
          {WALL.map((name, i) => (
            <div key={name} className={`flex flex-col items-center gap-1.5 ${i % 2 ? "translate-y-3" : ""}`}>
              <SkillIcon name={name} size={58} />
              <span className="text-[11px] font-semibold text-ink-soft truncate max-w-[80px]">
                {name === "Microsoft Excel" ? "Excel" : name}
              </span>
            </div>
          ))}
        </div>

        <p className="hidden lg:block mt-auto pt-10 text-xs text-ink-soft">
          Skill levels you enter are self-reported. Course completion is not proof of proficiency.
        </p>
      </section>

      {/* Form panel */}
      <section className="flex items-center justify-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-[400px]">{children}</div>
      </section>
    </main>
  );
}

export function PasswordToggle({ shown, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted hover:text-ink px-1"
      aria-label={shown ? "Hide password" : "Show password"}>
      {shown ? "Hide" : "Show"}
    </button>
  );
}

export function FormMessage({ message, type }) {
  if (!message) return null;
  return (
    <div role="status" className={`rounded-lg px-3 py-2.5 text-sm font-medium ${type === "success" ? "bg-go-soft text-go" : "bg-hot-soft text-hot"}`}>
      {message}
    </div>
  );
}
