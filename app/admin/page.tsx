"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Owner = {
  user_id: string;
  email: string;
  full_name: string;
  business_name: string;
  created_at: string;
};

export default function Admin() {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedLink, setCopiedLink] = useState("");
  const [copyError, setCopyError] = useState("");

  async function load() {
    const session = await authClient.getSession();
    if (!session.data?.user) {
      window.location.href = "/auth/sign-in";
      return;
    }
    const response = await fetch("/api/admin/owners");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load applications.");
    setOwners(data.owners || []);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  async function approve(id: string) {
    setError("");
    const response = await fetch("/api/admin/owners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: id, action: "approve" }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not approve owner.");
      return;
    }
    setOwners((current) => current.filter((owner) => owner.user_id !== id));
  }

  const base = typeof window !== "undefined" ? window.location.origin : "https://bizconnect-kenya-app.onrender.com";

  async function copyLink(label: string, path: string) {
    const url = base + path;
    setCopyError("");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const field = document.createElement("textarea");
        field.value = url;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(field);
        if (!copied) throw new Error("Copy is not supported by this browser.");
      }
      setCopiedLink(label);
    } catch {
      setCopyError("Could not copy automatically. Open the link and copy it from your browser address bar.");
    }
  }

  return (
    <main className="page">
      <div className="pagehead">
        <div>
          <a className="brand" href="/">Biz<span>Connect</span></a>
          <h1 style={{ fontFamily: "Manrope" }}>Super admin</h1>
          <p className="muted">Manage business access to the platform.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn secondary" type="button" onClick={() => setShowSettings((open) => !open)} aria-expanded={showSettings}>
            {showSettings ? "Close settings" : "Settings"}
          </button>
          <button className="btn secondary" onClick={async () => { await authClient.signOut(); window.location.href = "/"; }}>
            Sign out
          </button>
        </div>
      </div>

      {showSettings && (
        <section className="panel" aria-label="Admin settings">
          <h2>Platform links</h2>
          <p className="muted">Quick links to the other BizConnect portals.</p>
          <div className="listrow">
            <div><strong>Customer marketplace</strong><div className="muted">Customers browse published products.</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><a className="btn" href={`${base}/shop`}>Open marketplace</a><button className="btn secondary" type="button" onClick={() => copyLink("Customer marketplace", "/shop")}>Copy link</button></div>
          </div>
          <div className="listrow">
            <div><strong>Business-owner portal</strong><div className="muted">Owners apply and manage their products.</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><a className="btn" href={`${base}/owner`}>Open owner portal</a><button className="btn secondary" type="button" onClick={() => copyLink("Business-owner portal", "/owner")}>Copy link</button></div>
          </div>
          <div className="listrow">
            <div><strong>Admin portal</strong><div className="muted">Return to platform administration.</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><a className="btn secondary" href={`${base}/admin`}>Open admin portal</a><button className="btn secondary" type="button" onClick={() => copyLink("Admin portal", "/admin")}>Copy link</button></div>
          </div>
          {copiedLink && <p className="notice" role="status">{copiedLink} link copied.</p>}
          {copyError && <p className="notice error" role="alert">{copyError}</p>}
        </section>
      )}

      {error && <div className="notice error">{error}</div>}

      <section className="panel">
        <h2>Business applications</h2>
        {loading ? <p>Loading…</p> : owners.length === 0 ? (
          <p className="muted">No pending business applications.</p>
        ) : owners.map((owner) => (
          <div className="listrow" key={owner.user_id}>
            <div>
              <strong>{owner.business_name}</strong>
              <div className="muted">{owner.full_name} · {owner.email}</div>
            </div>
            <button className="btn" onClick={() => approve(owner.user_id)}>Approve owner</button>
          </div>
        ))}
      </section>

      <section className="panel">
        <h3>Admin access</h3>
        <p className="muted">Only the email configured as SUPER_ADMIN_EMAIL can access this portal.</p>
      </section>
    </main>
  );
}
