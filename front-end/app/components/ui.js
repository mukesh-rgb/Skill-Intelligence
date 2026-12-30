"use client";

// Shared building blocks so every module uses the same yellow + white look.

import { Loader2, AlertTriangle, Info } from "lucide-react";

export function PageHeader({ title, highlight, description, children }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
      <div>
        <h1 className="text-[28px] md:text-[34px] leading-tight font-extrabold tracking-tight text-ink">
          {[title, highlight].filter(Boolean).join(" ")}
        </h1>
        {description && (
          <p className="text-muted text-[15px] mt-2 max-w-2xl leading-relaxed">{description}</p>
        )}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ className = "", children }) {
  return (
    <div className={`rounded-2xl border border-line bg-white p-6 shadow-card ${className}`}>
      {children}
    </div>
  );
}

export function CardTitle({ icon: Icon, title, subtitle, right }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="w-10 h-10 rounded-full bg-sun-soft flex items-center justify-center shrink-0">
            <Icon size={19} className="text-ink" />
          </div>
        )}
        <div>
          <h3 className="font-bold text-[15px] text-ink">{title}</h3>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function Button({ children, onClick, disabled, variant = "primary", className = "", type = "button", title }) {
  const styles = {
    primary: "bg-ink text-white hover:bg-ink-soft",
    sun: "bg-sun text-ink hover:bg-sun-deep",
    ghost: "border border-line bg-white text-ink hover:border-ink",
    danger: "border border-hot/30 bg-white text-hot hover:bg-hot-soft",
  };
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${styles[variant] || styles.primary} ${className}`}>
      {children}
    </button>
  );
}

const PILL_TONES = {
  gray: "bg-line-soft text-ink-soft",
  purple: "bg-violet-50 text-violet-700",
  cyan: "bg-tag-soft text-tag",
  blue: "bg-tag-soft text-tag",
  pink: "bg-hot-soft text-hot",
  red: "bg-hot-soft text-hot",
  emerald: "bg-go-soft text-go",
  amber: "bg-warm-soft text-warm",
  sun: "bg-sun-soft text-ink",
};

export function Pill({ children, tone = "gray", className = "", title }) {
  return (
    <span title={title}
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md ${PILL_TONES[tone] || PILL_TONES.gray} ${className}`}>
      {children}
    </span>
  );
}

export function ProgressBar({ value = 0, className = "", tone = "ink" }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  const fill = { emerald: "bg-go", amber: "bg-warm", pink: "bg-hot", sun: "bg-sun-deep" }[tone] || "bg-ink";
  return (
    <div className={`h-2 w-full rounded-full bg-line-soft overflow-hidden ${className}`}>
      <div className={`h-full rounded-full ${fill} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// Colour used for a coverage value everywhere (rings, skill tiles)
export function coverageColor(value) {
  if (value >= 0.7) return "#24963F";
  if (value >= 0.4) return "#F2A60C";
  return "#D93025";
}

export function Ring({ value = 0, size = 128, label, sublabel, color }) {
  const stroke = Math.max(4, Math.round(size / 13));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#EFEFEF" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color || coverageColor(pct)} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-extrabold text-ink">{label ?? `${Math.round(pct * 100)}%`}</span>
        {sublabel && <span className="text-[11px] text-muted mt-0.5 px-3 leading-tight">{sublabel}</span>}
      </div>
    </div>
  );
}

export function Loading({ text = "Loading..." }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Loader2 size={26} className="text-ink animate-spin mb-3" />
      <p className="text-sm text-muted">{text}</p>
    </div>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl bg-hot-soft p-4 text-[13px] text-hot">
      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
      {message}
    </div>
  );
}

export function Notice({ children, tone = "amber" }) {
  const tones = {
    amber: "bg-sun-wash border-sun text-ink-soft",
    cyan: "bg-tag-soft border-tag/30 text-ink-soft",
  };
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-[13px] leading-relaxed ${tones[tone] || tones.amber}`}>
      <Info size={15} className="shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="rounded-2xl bg-sun-wash border border-sun/60 flex flex-col items-center justify-center text-center p-10">
      {Icon && (
        <div className="w-14 h-14 rounded-full bg-sun flex items-center justify-center mb-4">
          <Icon size={24} className="text-ink" />
        </div>
      )}
      <p className="text-base font-bold text-ink">{title}</p>
      {text && <p className="text-sm text-muted mt-2 max-w-md leading-relaxed">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const LEVELS = ["Fundamentals", "Intermediate", "Advanced"];

export const TIER_TONE = { High: "pink", Medium: "amber", Low: "gray" };
