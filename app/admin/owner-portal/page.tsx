"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function OwnerPortalPreview() {
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await authClient.getSession();
        if (!session.data?.user) {
          window.location.replace("/auth/sign-in");
          return;
        }
        const response = await fetch("/api/admin/owners", { cache: "no-store" });
        if (response.status === 401 || response.status === 403) {
          if (active) setDenied(true);
          return;
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not verify admin access.");
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load the preview.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  if (loading) return <main className="page"><p>Checking admin access…</p></main>;
  if (denied) return <main className="page"><section className="panel"><h1>Admin access required</h1><p className="muted">This private preview is only available to the configured super administrator.</p><a className="btn secondary" href="/admin">Return to admin portal</a></section></main>;
  if (error) return <main className="page"><div className="notice error">{error}</div><a className="btn secondary" href="/admin">Back to admin</a></main>;

  return (
    <main className="page">
      <div className="pagehead">
        <div>
          <a className="brand" href="/">Biz<span>Connect</span></a>
          <p className="muted">ADMIN WORKSPACE / OWNER PORTAL</p>
          <h1 style={{ fontFamily: "Manrope" }}>Business Owner Portal Preview</h1>
          <p className="muted">Inspect the page business owners use to manage their shop and product listings.</p>
        </div>
        <a className="btn secondary" href="/admin">← Admin portal</a>
      </div>

      <div className="notice" role="status">
        <strong>Private preview only.</strong> This is a visual sample. The fields and buttons below are disabled and do not save data, upload products, or contact anyone.
      </div>

      <section className="panel">
        <span className="tag">Approved business owner workspace</span>
        <h2>Example Store</h2>
        <p className="muted">Your shop, your products, your control.</p>

        <div className="owner-whatsapp-card">
          <div>
            <span className="owner-product-box-number">CUSTOMER CONTACT</span>
            <h3>Connect your WhatsApp</h3>
            <p className="muted">Add the WhatsApp number customers should use to ask questions and place orders. Use a Kenyan mobile number.</p>
          </div>
          <div className="owner-whatsapp-form">
            <div className="field">
              <label htmlFor="preview-whatsapp">WhatsApp number</label>
              <input id="preview-whatsapp" type="tel" value="0712 345 678" disabled readOnly />
            </div>
            <button className="btn" type="button" disabled>Save WhatsApp contact</button>
          </div>
          <small className="muted">The saved number appears as a chat button on the owner's product listings.</small>
        </div>

        <div className="owner-product-boxes" style={{ marginTop: 24 }}>
          <section className="owner-product-box">
            <div className="owner-product-box-heading">
              <div><span className="owner-product-box-number">PRODUCT 01</span><h3>Product details</h3></div>
            </div>
            <div className="grid2">
              <div className="field"><label>Product name</label><input value="Example product" disabled readOnly /></div>
              <div className="field"><label>Price (KES)</label><input value="1,500" disabled readOnly /></div>
            </div>
            <div className="field"><label>Size</label><input value="Medium" disabled readOnly /></div>
            <div className="field"><label>Description (optional)</label><textarea rows={2} value="A short optional description of the product." disabled readOnly /></div>
            <div className="field">
              <label>Upload product photo (required)</label>
              <div className="notice muted">Product photo upload field — JPG, PNG or WebP, maximum 5 MB.</div>
            </div>
          </section>
          <section className="owner-product-box">
            <div className="owner-product-box-heading">
              <div><span className="owner-product-box-number">PRODUCT 02</span><h3>Another product</h3></div>
            </div>
            <p className="muted">Owners can add several separate product boxes and publish them together.</p>
          </section>
        </div>
        <div className="owner-product-form-actions">
          <button className="btn secondary" type="button" disabled>+ Add another product box</button>
          <button className="btn" type="button" disabled>Publish products</button>
        </div>
      </section>

      <section className="panel">
        <h2>How access works</h2>
        <p className="muted">Business owners sign in to their own portal. Only approved owners can connect WhatsApp and publish products. This preview does not expose other owners' accounts or grant admin access.</p>
        <a className="btn secondary" href="/owner">Open the actual owner portal</a>
      </section>
    </main>
  );
}
