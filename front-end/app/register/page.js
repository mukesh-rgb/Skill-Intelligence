"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthLayout, { PasswordToggle, FormMessage } from "../components/AuthLayout";
import { API_URL } from "../lib/api";

export default function Register() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    const form = e.currentTarget;
    const fullName = form.fullName.value.trim();
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    const confirmPassword = form.confirmPassword.value;

    if (password !== confirmPassword) {
      setMessage("The two passwords don't match. Type them again.");
      setMessageType("error");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName, email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Couldn't create the account. Check the details and try again.");
      }

      setMessage("Account created. Taking you to sign in...");
      setMessageType("success");
      form.reset();
      setTimeout(() => router.push("/"), 1500);
    } catch (error) {
      setMessage(error.message === "Failed to fetch"
        ? "Can't reach the server. Check that the backend is running."
        : error.message || "Can't reach the server. Check that the backend is running.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="text-[28px] font-extrabold tracking-tight text-ink">Create your account</h2>
      <p className="mt-1.5 text-[15px] text-muted">It takes a minute. Your resume comes next.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="fullName" className="mb-1.5 block text-sm font-semibold text-ink">Full name</label>
          <input id="fullName" type="text" name="fullName" placeholder="Your full name" required
            minLength={2} maxLength={100} autoComplete="name" className="field" />
        </div>

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-ink">Email</label>
          <input id="email" type="email" name="email" placeholder="name@example.com" required
            autoComplete="email" className="field" />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-ink">Password</label>
            <div className="relative">
              <input id="password" type={showPassword ? "text" : "password"} name="password"
                placeholder="8+ characters" minLength={8} maxLength={128} required
                autoComplete="new-password" className="field pr-16" />
              <PasswordToggle shown={showPassword} onClick={() => setShowPassword(!showPassword)} />
            </div>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-semibold text-ink">Confirm password</label>
            <div className="relative">
              <input id="confirmPassword" type={showConfirmPassword ? "text" : "password"} name="confirmPassword"
                placeholder="Type it again" minLength={8} required
                autoComplete="new-password" className="field pr-16" />
              <PasswordToggle shown={showConfirmPassword} onClick={() => setShowConfirmPassword(!showConfirmPassword)} />
            </div>
          </div>
        </div>

        <label className="flex items-start gap-3 pt-1 cursor-pointer">
          <input type="checkbox" required className="mt-0.5 h-4 w-4 accent-ink" />
          <span className="text-[13px] leading-5 text-muted">I agree to the Terms of Service and Privacy Policy.</span>
        </label>

        <FormMessage message={message} type={messageType} />

        <button type="submit" disabled={loading}
          className="w-full rounded-lg bg-ink py-3.5 text-[15px] font-bold text-white hover:bg-ink-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
          {loading ? "Creating account..." : "Create account"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/" className="font-bold text-ink underline decoration-sun decoration-[3px] underline-offset-4 hover:decoration-ink">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
