"use client";

// Real logo for each skill (Devicon, MIT licence, stored in /public/skill-icons).
// Skills without an official logo get a coloured badge with short letters instead.

const LOGOS = {
  "Python": "python",
  "SQL": "mysql",
  "Pandas": "pandas",
  "NumPy": "numpy",
  "Data Visualization": "matplotlib",
  "Scikit-learn": "scikitlearn",
  "Machine Learning": "jupyter",
  "PyTorch": "pytorch",
  "TensorFlow": "tensorflow",
  "Large Language Models": "huggingface",
  "Docker": "docker",
  "Git": "git",
  "Linux": "linux",
  "FastAPI": "fastapi",
  "HTML": "html5",
  "CSS": "css3",
  "JavaScript": "javascript",
  "TypeScript": "typescript",
  "React": "react",
  "Next.js": "nextjs",
  "Node.js": "nodejs",
  "MongoDB": "mongodb",
  "Apache Spark": "apachespark",
  "Airflow": "apacheairflow",
  "AWS": "amazonwebservices",
  "Data Warehousing": "postgresql",
  // names used by the resume skill extractor
  "Matplotlib": "matplotlib",
  "PostgreSQL": "postgresql",
  "MySQL": "mysql",
  "Jupyter": "jupyter",
  "Jupyter Notebook": "jupyter",
  "Hugging Face": "huggingface",
  "Amazon Web Services": "amazonwebservices",
  "Apache Airflow": "apacheairflow",
  "Spark": "apachespark",
  "PySpark": "apachespark",
  "HTML5": "html5",
  "CSS3": "css3",
  "Keras": "tensorflow",
};

const BADGES = {
  "Microsoft Excel": { text: "X", bg: "#1D6F42", fg: "#fff" },
  "Power BI": { text: "BI", bg: "#F2C811", fg: "#1C1C1C" },
  "Tableau": { text: "T", bg: "#1F4E79", fg: "#fff" },
  "Statistics": { text: "σ", bg: "#5B3CC4", fg: "#fff" },
  "Linear Algebra": { text: "λ", bg: "#0E7C86", fg: "#fff" },
  "Deep Learning": { text: "DL", bg: "#E4572E", fg: "#fff" },
  "Natural Language Processing": { text: "NLP", bg: "#7A3FD1", fg: "#fff" },
  "MLOps": { text: "Ops", bg: "#2F4858", fg: "#fff" },
  "REST APIs": { text: "API", bg: "#256FEF", fg: "#fff" },
  "Data Structures and Algorithms": { text: "DSA", bg: "#1C1C1C", fg: "#FFD02B" },
  "ETL": { text: "ETL", bg: "#8E5A1E", fg: "#fff" },
};

const FALLBACK_COLORS = ["#E4572E", "#256FEF", "#24963F", "#7A3FD1", "#0E7C86", "#B26A00"];

function initials(name = "") {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2);
  return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
}

export function hasLogo(name) {
  return Boolean(LOGOS[name]);
}

/** Skill logo inside a white circle. `size` is the circle size in px. */
export default function SkillIcon({ name, size = 48, className = "", plain = false }) {
  const logo = LOGOS[name];
  const inner = Math.round(size * 0.56);

  if (logo) {
    return (
      <span className={`inline-flex items-center justify-center rounded-full shrink-0 ${plain ? "" : "bg-white shadow-card"} ${className}`}
        style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/skill-icons/${logo}.svg`} alt="" width={inner} height={inner} style={{ width: inner, height: inner }} />
      </span>
    );
  }

  const badge = BADGES[name] || {
    text: initials(name),
    bg: FALLBACK_COLORS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % FALLBACK_COLORS.length],
    fg: "#fff",
  };
  const fontSize = Math.round(size * (badge.text.length > 2 ? 0.26 : 0.36));
  return (
    <span aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full shrink-0 font-extrabold ${className}`}
      style={{ width: size, height: size, background: badge.bg, color: badge.fg, fontSize }}>
      {badge.text}
    </span>
  );
}
