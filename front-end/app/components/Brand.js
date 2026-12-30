// The Skill Intelligence wordmark, used in the top bar and on the sign-in pages.

export default function Brand({ size = "md", className = "" }) {
  const text = size === "lg" ? "text-[30px]" : size === "sm" ? "text-lg" : "text-[22px]";
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold italic tracking-tight text-ink select-none ${text} ${className}`}>
      <svg viewBox="0 0 32 32" className={size === "lg" ? "w-9 h-9" : "w-7 h-7"} aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#1C1C1C" />
        <rect x="7" y="18" width="4" height="7" rx="1.5" fill="#FFD02B" />
        <rect x="14" y="13" width="4" height="12" rx="1.5" fill="#FFD02B" />
        <rect x="21" y="7" width="4" height="18" rx="1.5" fill="#FFFFFF" />
      </svg>
      Skill Intelligence
    </span>
  );
}
