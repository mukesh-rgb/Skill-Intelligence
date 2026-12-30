// Shared animated brain logo (login page + dashboard sidebar).
// Animation styles live in app/globals.css (.brain-*).
export default function BrainLogo({ className = "" }) {
  // Left-hemisphere folds; the right side is mirrored in the SVG below
  const folds = [
    "M28 37 C36 33 42 41 51 37",
    "M21 55 C30 51 37 60 50 56",
    "M28 74 C36 69 43 79 52 73",
  ];
  const nodes = [
    [51, 37], [50, 56], [52, 73],
    [69, 37], [70, 56], [68, 73],
  ];

  return (
    <svg
      viewBox="0 0 120 120"
      className={`brain-logo ${className}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Skill Intelligence brain logo"
    >
      <defs>
        <linearGradient id="brainGradient" x1="10" y1="10" x2="110" y2="110">
          <stop offset="0%" stopColor="#E879F9" />
          <stop offset="50%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#00D9FF" />
        </linearGradient>

        <radialGradient id="brainCore" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#00D9FF" />
          <stop offset="100%" stopColor="#00D9FF" stopOpacity="0" />
        </radialGradient>

        <filter id="brainGlow">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Two hemispheres */}
      <g
        stroke="url(#brainGradient)"
        strokeWidth="3.5"
        strokeLinejoin="round"
        filter="url(#brainGlow)"
        className="brain-outline"
      >
        <path d="M58 18 C48 12 34 14 29 24 C20 25 14 34 17 43 C10 49 10 61 17 67 C14 76 20 86 30 87 C34 96 46 100 58 94 Z" />
        <path d="M62 18 C72 12 86 14 91 24 C100 25 106 34 103 43 C110 49 110 61 103 67 C106 76 100 86 90 87 C86 96 74 100 62 94 Z" />
      </g>

      {/* Brain folds with flowing signal */}
      <g stroke="#A5B4FC" strokeWidth="2" strokeLinecap="round" className="brain-folds">
        {folds.map((d, i) => (
          <path key={`l${i}`} d={d} />
        ))}
        <g transform="translate(120 0) scale(-1 1)">
          {folds.map((d, i) => (
            <path key={`r${i}`} d={d} />
          ))}
        </g>
      </g>

      {/* Neural bridges across the hemispheres */}
      <g stroke="#00D9FF" strokeWidth="1.5" strokeLinecap="round" opacity="0.8">
        <path d="M51 37 L60 56 L69 37" />
        <path d="M50 56 L70 56" />
        <path d="M52 73 L60 56 L68 73" />
      </g>

      {/* Synapse nodes */}
      <g fill="#00D9FF" filter="url(#brainGlow)">
        {nodes.map(([cx, cy], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r="3"
            className="brain-node"
            style={{ animationDelay: `${i * 0.35}s` }}
          />
        ))}
      </g>

      {/* Pulsing AI core */}
      <circle cx="60" cy="56" r="11" fill="url(#brainCore)" className="brain-core" />
      <circle cx="60" cy="56" r="3.5" fill="#FFFFFF" />

      {/* Signals travelling along the folds */}
      {[...folds.map((d) => ({ d, flip: false })), ...folds.map((d) => ({ d, flip: true }))].map(
        ({ d, flip }, i) => (
          <g key={`s${i}`} transform={flip ? "translate(120 0) scale(-1 1)" : undefined}>
            <circle r="1.8" fill="#FFFFFF" filter="url(#brainGlow)">
              <animateMotion
                dur="2.4s"
                begin={`${i * 0.4}s`}
                repeatCount="indefinite"
                path={d}
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                dur="2.4s"
                begin={`${i * 0.4}s`}
                repeatCount="indefinite"
              />
            </circle>
          </g>
        )
      )}
    </svg>
  );
}
