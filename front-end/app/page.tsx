"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthLayout, { PasswordToggle, FormMessage } from "./components/AuthLayout";
import { API_URL } from "./lib/api";

export default function Home() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const password = String(formData.get("password") || "");

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Invalid email or password.");
      }

      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));

      setMessage("Signed in. Opening your dashboard...");
      setMessageType("success");
      setTimeout(() => router.push("/dashboard"), 600);
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      setMessage(text === "Failed to fetch"
        ? "Can't reach the server. Check that the backend is running."
        : text || "Can't reach the server. Check that the backend is running.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="text-[28px] font-extrabold tracking-tight text-ink">Sign in</h2>
      <p className="mt-1.5 text-[15px] text-muted">Welcome back. Pick up where you left off.</p>

      <form className="mt-8 space-y-5" onSubmit={handleLogin}>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-ink">Email</label>
          <input id="email" type="email" name="email" placeholder="name@example.com" required
            autoComplete="email" className="field" />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-ink">Password</label>
          <div className="relative">
            <input id="password" type={showPassword ? "text" : "password"} name="password"
              placeholder="Your password" required autoComplete="current-password" className="field pr-16" />
            <PasswordToggle shown={showPassword} onClick={() => setShowPassword(!showPassword)} />
          </div>
        </div>

        <FormMessage message={message} type={messageType} />

        <button type="submit" disabled={loading}
          className="w-full rounded-lg bg-ink py-3.5 text-[15px] font-bold text-white hover:bg-ink-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-muted">
        New here?{" "}
        <Link href="/register" className="font-bold text-ink underline decoration-sun decoration-[3px] underline-offset-4 hover:decoration-ink">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
