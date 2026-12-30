"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, UploadCloud, Loader2, CheckCircle2, AlertTriangle, X, RotateCcw, ChevronDown } from "lucide-react";
import { API_URL } from "../lib/api";
import { PageHeader, Notice } from "./ui";
import SkillIcon from "./SkillIcon";
const MAX_SIZE_MB = 5;
const ALLOWED = [".pdf", ".docx"];

function getExtension(name = "") {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ResumeIntelligence({ onUnauthorized, onAnalyzed }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [showText, setShowText] = useState(false);

  // Load the user's last saved analysis so they don't have to re-upload
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setLoadingSaved(false);
      return;
    }

    fetch(`${API_URL}/api/resume/latest`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((response) => {
        if (response.status === 401) {
          onUnauthorized?.();
          return null;
        }
        return response.ok ? response.json() : null;
      })
      .then((data) => {
        if (data) setResult(data);
      })
      .catch(() => {})
      .finally(() => setLoadingSaved(false));
    // Run once when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Client-side check (the backend checks again)
  const selectFile = (picked) => {
    setError("");
    setResult(null);
    if (!picked) return;

    if (!ALLOWED.includes(getExtension(picked.name))) {
      setFile(null);
      setError("That file type isn't supported. Upload a PDF or DOCX.");
      return;
    }

    if (picked.size > MAX_SIZE_MB * 1024 * 1024) {
      setFile(null);
      setError(`That file is over ${MAX_SIZE_MB} MB. Upload a smaller PDF or DOCX.`);
      return;
    }

    setFile(picked);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    selectFile(e.dataTransfer.files?.[0]);
  };

  const reset = () => {
    setFile(null);
    setResult(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleUpload = async () => {
    if (!file) return;

    const token = localStorage.getItem("access_token");
    if (!token) {
      onUnauthorized?.();
      return;
    }

    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_URL}/api/resume/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (response.status === 401) {
        onUnauthorized?.();
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Upload failed."
        );
      }

      setResult(data);
      onAnalyzed?.(data);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Can't reach the server. Check that the backend is running."
          : err.message
      );
    } finally {
      setUploading(false);
    }
  };

  const skills = result?.skills;

  return (
    <div>
      <PageHeader title="Upload your resume"
        description="We read your PDF or DOCX and pick out the technical skills it mentions." />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* UPLOAD */}
        <section className="lg:col-span-2">
          <div
            role="button"
            tabIndex={0}
            onClick={() => !uploading && inputRef.current?.click()}
            onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !uploading) { e.preventDefault(); inputRef.current?.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition-colors ${dragging ? "border-ink bg-sun" : "border-sun-deep bg-sun-soft hover:bg-sun/60"}`}
          >
            <div className="w-16 h-16 mx-auto rounded-full bg-white flex items-center justify-center mb-4 shadow-card">
              <UploadCloud size={28} className="text-ink" />
            </div>
            <p className="text-base font-bold">{dragging ? "Drop it here" : "Drag your resume here"}</p>
            <p className="text-sm text-ink-soft mt-1.5">
              or <span className="font-bold underline underline-offset-2">choose a file</span>. PDF or DOCX, up to {MAX_SIZE_MB} MB.
            </p>
            <input ref={inputRef} type="file" accept=".pdf,.docx" className="hidden"
              onChange={(e) => selectFile(e.target.files?.[0])} />
          </div>

          {file && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-white p-3.5 shadow-card">
              <div className="w-10 h-10 rounded-lg bg-sun-soft flex items-center justify-center shrink-0">
                <FileText size={19} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold truncate">{file.name}</p>
                <p className="text-xs text-muted">{getExtension(file.name).slice(1).toUpperCase()} · {formatSize(file.size)}</p>
              </div>
              {!uploading && (
                <button onClick={reset} className="text-muted hover:text-ink p-1" aria-label="Remove file">
                  <X size={18} />
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-hot-soft p-3.5 text-[13px] text-hot">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          <button onClick={handleUpload} disabled={!file || uploading}
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-lg py-3.5 text-[15px] font-bold bg-ink text-white hover:bg-ink-soft disabled:opacity-35 disabled:cursor-not-allowed transition-colors">
            {uploading ? <><Loader2 size={17} className="animate-spin" />Reading your resume...</> : "Find my skills"}
          </button>
        </section>

        {/* RESULT */}
        <section className="lg:col-span-3">
          {result ? (
            <div className="rounded-3xl border border-line bg-white shadow-card overflow-hidden">
              <div className="px-6 py-5 border-b border-line flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 size={22} className="text-go shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold truncate">{result.filename}</p>
                    <p className="text-xs text-muted">
                      {result.file_type?.toUpperCase()} · {result.word_count} words
                      {result.created_at && ` · saved ${new Date(result.created_at).toLocaleDateString()}`}
                    </p>
                  </div>
                </div>
                <button onClick={reset} className="flex items-center gap-1.5 text-sm font-bold hover:underline">
                  <RotateCcw size={14} /> Upload another
                </button>
              </div>

              <div className="p-6">
                {skills ? (
                  <>
                    <h2 className="text-xl font-extrabold tracking-tight">
                      {skills.total_skills} {skills.total_skills === 1 ? "skill" : "skills"} found
                    </h2>
                    {skills.total_skills === 0 ? (
                      <p className="text-sm text-muted mt-2">
                        We couldn&apos;t find any technical skills. Make sure your resume has a Skills section written as text, not as an image.
                      </p>
                    ) : (
                      <div className="mt-5 space-y-6">
                        {Object.entries(skills.by_category).map(([category, names]) => (
                          <div key={category}>
                            <h3 className="text-sm font-bold text-ink-soft mb-1">{category}</h3>
                            {category.startsWith("Other") && (
                              <p className="text-xs text-muted mb-2">In your Skills section, but not in our skill database yet.</p>
                            )}
                            <div className="flex flex-wrap gap-2 mt-2">
                              {names.map((name) => {
                                const skill = skills.skills.find((s) => s.name === name);
                                return (
                                  <span key={name} title={skill?.matched_as?.length ? `Found as: ${skill.matched_as.join(", ")}` : undefined}
                                    className={`inline-flex items-center gap-2 rounded-full pl-1 pr-3 py-1 text-[13px] font-semibold ${category.startsWith("Other") ? "border border-dashed border-line text-ink-soft" : "bg-sun-wash border border-sun/60"}`}>
                                    <SkillIcon name={name} size={26} />
                                    {name}
                                    {skill?.mentions > 1 && <span className="text-muted font-medium">×{skill.mentions}</span>}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-faint mt-6">How we found them: {skills.method}</p>
                  </>
                ) : (
                  <p className="text-sm text-muted">Text extracted. Skills will appear here.</p>
                )}

                <button onClick={() => setShowText(!showText)} aria-expanded={showText}
                  className="mt-6 flex items-center gap-1.5 text-sm font-bold">
                  See the text we read <ChevronDown size={16} className={`transition-transform ${showText ? "rotate-180" : ""}`} />
                </button>
                {showText && (
                  <pre className="mt-3 max-h-[380px] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-line-soft p-4 text-xs leading-relaxed text-ink-soft font-sans">
                    {result.text}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[300px] rounded-3xl border-2 border-dashed border-line flex flex-col items-center justify-center text-center p-8">
              {uploading || loadingSaved ? (
                <>
                  <Loader2 size={26} className="animate-spin mb-3" />
                  <p className="text-sm text-muted">{uploading ? "Reading your resume..." : "Loading your saved resume..."}</p>
                </>
              ) : (
                <>
                  <div className="flex -space-x-3 mb-5" aria-hidden="true">
                    {["Python", "SQL", "React", "Power BI"].map((n) => <SkillIcon key={n} name={n} size={48} className="ring-4 ring-white" />)}
                  </div>
                  <p className="text-base font-bold">Your skills will show up here</p>
                  <p className="text-sm text-muted mt-1.5 max-w-sm">Upload your resume and we&apos;ll list every technical skill it mentions, grouped by type.</p>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      {skills && (
        <div className="mt-6">
          <Notice>These skills come from your resume. They show what you&apos;ve listed, not how well you know each one.</Notice>
        </div>
      )}
    </div>
  );
}
