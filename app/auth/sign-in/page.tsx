"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

type Mode = "signin" | "signup" | "verify";

export default function SignIn() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const result = await authClient.signUp.email({ name, email, password });
        if (result.error) throw new Error(result.error.message || "Could not create account.");
        setMode("verify");
        setMessage("We sent a verification code to your email. Enter it below to activate your account.");
        return;
      }

      if (mode === "verify") {
        const result = await authClient.emailOtp.verifyEmail({ email, otp });
        if (result.error) throw new Error(result.error.message || "The verification code is invalid.");
        window.location.href = "/shop";
        return;
      }

      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        const errorMessage = result.error.message || "Sign in failed.";
        if (/verification|required|verify/i.test(errorMessage)) {
          setMode("verify");
          setMessage("Your account needs email verification. Check your inbox for the one-time code, then enter it below.");
          return;
        }
        throw new Error(errorMessage);
      }
      window.location.href = "/shop";
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
      if (result.error) throw new Error(result.error.message || "Could not resend the code.");
      setMessage("A new verification code has been sent to your email.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not resend the code.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Verify your email";

  return (
    <main className="authbox">
      <a className="brand" href="/">Biz<span>Connect</span></a>
      <h1>{title}</h1>
      <p className="muted">
        {mode === "verify"
          ? `Enter the one-time code sent to ${email}.`
          : "Sign in or create an account to access the marketplace."}
      </p>
      <form onSubmit={submit}>
        {mode === "signup" && <div className="field"><label>Full name</label><input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></div>}
        {mode !== "verify" && <div className="field"><label>Email address</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></div>}
        {mode === "verify" && <div className="field"><label>Verification code</label><input inputMode="numeric" autoComplete="one-time-code" required value={otp} onChange={e => setOtp(e.target.value)} placeholder="Enter email code" /></div>}
        {mode !== "verify" && <div className="field"><label>Password</label><input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></div>}
        {message && <div className="notice">{message}</div>}
        <button className="btn" disabled={busy} style={{ width: "100%", marginTop: 12 }}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Verify email"}
        </button>
      </form>
      {mode === "verify" ? (
        <p className="muted" style={{ fontSize: 14, marginTop: 20 }}>
          Didn't receive a code? <button type="button" disabled={busy} onClick={resendCode} style={{ border: 0, background: "none", color: "var(--green)", fontWeight: 700, cursor: "pointer" }}>Resend code</button>
        </p>
      ) : (
        <p className="muted" style={{ fontSize: 14, marginTop: 20 }}>
          {mode === "signin" ? "New to BizConnect?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(""); }} style={{ border: 0, background: "none", color: "var(--green)", fontWeight: 700, cursor: "pointer" }}>
            {mode === "signin" ? "Create account" : "Sign in"}
          </button>
        </p>
      )}
    </main>
  );
}
