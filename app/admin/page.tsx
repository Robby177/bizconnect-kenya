"use client";

import { useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Owner = {
  user_id: string;
  email: string;
  full_name: string;
  business_name: string;
  created_at: string;
};

const PORTALS = [
  { label: "Customer marketplace", path: "/shop", description: "Customers browse published products." },
  { label: "Marketplace layout planner", path: "/admin/marketplace", description: "Design and preview the customer marketplace before publishing." },
  { label: "Business owner portal preview", path: "/admin/owner-portal", description: "Preview the owner workspace, WhatsApp contact section, and product upload boxes." },
  { label: "Business-owner portal", path: "/owner", description: "Owners apply and manage their products." },
  { label: "Admin portal", path: "/admin", description: "Return to platform administration." },
];

async function readResponse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

export default function Admin() {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedLink, setCopiedLink] = useState("");
  const [copyError, setCopyError] = useState("");
  const [approvingId, setApprovingId] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const session = await authClient.getSession();
      if (!session.data?.user) {
        window.location.replace("/auth/sign-in");
        return;
      }
      const response = await fetch("/api/admin/owners", { cache: "no-store" });
      const data = await readResponse(response);
      setOwners(Array.isArray(data.owners) ? data.owners : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function approve(id: string) {
    if (approvingId) return;
    setApprovingId(id);
    setError("");
    try {
      const response = await fetch("/api/admin/owners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: id, action: "approve" }),
      });
      await readResponse(response);
      setOwners(current => current.filter(owner => owner.user_id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve owner.");
    } finally {
      setApprovingId("");
    }
  }

  const base = typeof window !== "undefined" ? window.location.origin : "https://bizconnect-kenya-app.onrender.com";

  async function copyLink(label: string, path: string) {
    const url = base + path;
    setCopyError("");
    setCopiedLink("");
    let field: HTMLTextAreaElement | null = null;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        field = document.createElement("textarea");
        field.value = url;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.left = "-9999px";
        document.body.appendChild(field);
        field.select();
        if (!document.execCommand("copy")) throw new Error("Copy is not supported by this browser.");
      }
      setCopiedLink(label);
    } catch {
      setCopyError("Automatic copying is unavailable. Open the portal link and copy it from your browser address bar.");
    } finally {
      field?.remove();
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      window.location.replace("/");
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
          <button className="btn secondary" type="button" onClick={() => setShowSettings(open => !open)} aria-expanded={showSettings}>
            {showSettings ? "Close settings" : "Settings"}
          </button>
          <button className="btn secondary" type="button" disabled={signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>

      {showSettings && (
        <section className="panel" aria-label="Admin settings">
          <h2>Platform links</h2>
          <p className="muted">Open a portal or copy its full address to share.</p>
          {PORTALS.map(portal => (
            <div className="listrow" key={portal.path}>
              <div><strong>{portal.label}</strong><div className="muted">{portal.description}</div><div className="muted" style={{ fontSize: 12, overflowWrap: "anywhere" }}>{base + portal.path}</div></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <a className="btn secondary" href={portal.path}>Open</a>
                <button className="btn" type="button" onClick={() => void copyLink(portal.label, portal.path)}>Copy link</button>
              </div>
            </div>
          ))}
          {copiedLink && <p className="notice" role="status" aria-live="polite">{copiedLink} link copied.</p>}
          {copyError && <p className="notice error" role="alert">{copyError}</p>}
        </section>
      )}

      {error && <div className="notice error" role="alert">{error}<button className="btn secondary" type="button" onClick={() => void load()} style={{ marginLeft: 10 }}>Try again</button></div>}

      <section className="panel">
        <h2>Business applications</h2>
        {loading ? <p>Loading applications…</p> : owners.length === 0 ? (
          <p className="muted">No pending business applications.</p>
        ) : owners.map(owner => (
          <div className="listrow" key={owner.user_id}>
            <div>
              <strong>{owner.business_name}</strong>
              <div className="muted">{owner.full_name} · {owner.email}</div>
            </div>
            <button className="btn" type="button" disabled={Boolean(approvingId)} onClick={() => void approve(owner.user_id)}>
              {approvingId === owner.user_id ? "Approving…" : "Approve owner"}
            </button>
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
