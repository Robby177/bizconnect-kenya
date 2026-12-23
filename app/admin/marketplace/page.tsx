"use client";

import { useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Product = {
  id: string;
  name: string;
  description?: string;
  price_kes: string | number;
  size?: string;
  image_url?: string;
  business_name?: string;
};
type LayoutDraft = {
  title: string;
  subtitle: string;
  columns: "2" | "3" | "4";
  cardStyle: "standard" | "compact";
  showBusiness: boolean;
  showPrice: boolean;
  showSize: boolean;
  showDescription: boolean;
  showHero: boolean;
};
const DEFAULT_LAYOUT: LayoutDraft = {
  title: "Discover products",
  subtitle: "Shop from businesses on BizConnect Kenya.",
  columns: "3",
  cardStyle: "standard",
  showBusiness: true,
  showPrice: true,
  showSize: true,
  showDescription: false,
  showHero: true,
};
const STORAGE_KEY = "bizconnect-admin-marketplace-layout-v1";

export default function AdminMarketplaceDesigner() {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [layout, setLayout] = useState<LayoutDraft>(DEFAULT_LAYOUT);
  const [message, setMessage] = useState("");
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
        const adminResponse = await fetch("/api/admin/owners", { cache: "no-store" });
        if (adminResponse.status === 401 || adminResponse.status === 403) {
          window.location.replace("/shop");
          return;
        }
        const adminData = await adminResponse.json().catch(() => ({}));
        if (!adminResponse.ok) throw new Error(adminData.error || "Could not verify admin access.");
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          try { setLayout({ ...DEFAULT_LAYOUT, ...JSON.parse(saved) }); }
          catch { window.localStorage.removeItem(STORAGE_KEY); }
        }
        const productResponse = await fetch("/api/products", { cache: "no-store" });
        const productData = await productResponse.json().catch(() => ({}));
        if (productResponse.ok && Array.isArray(productData.products)) setProducts(productData.products);
        if (active) setAuthorized(true);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load the marketplace planner.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const sampleProducts = useMemo(() => products.length ? products.slice(0, 8) : [
    { id: "sample-1", name: "Sample product", price_kes: "1,200", size: "Medium", description: "A sample listing to help plan the layout.", business_name: "Sample business" },
    { id: "sample-2", name: "Another product", price_kes: "850", size: "Large", description: "Product description preview.", business_name: "Local shop" },
    { id: "sample-3", name: "Featured item", price_kes: "2,000", size: "500g", description: "Preview how another item will appear.", business_name: "BizConnect seller" },
  ] as Product[], [products]);

  function update<K extends keyof LayoutDraft>(key: K, value: LayoutDraft[K]) {
    setLayout(current => ({ ...current, [key]: value }));
    setMessage("");
  }
  function saveDraft() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
      setMessage("Layout draft saved on this device. The live customer marketplace has not been changed.");
      setError("");
    } catch { setError("Could not save this draft in your browser."); }
  }
  function resetDraft() {
    setLayout(DEFAULT_LAYOUT);
    window.localStorage.removeItem(STORAGE_KEY);
    setMessage("Planner reset to the default layout. The live marketplace is unchanged.");
    setError("");
  }

  if (loading) return <main className="page"><p>Loading admin marketplace planner…</p></main>;
  if (!authorized) return <main className="page"><div className="notice error">{error || "Admin access is required."}</div><a className="btn secondary" href="/admin">Back to admin</a></main>;

  return (
    <main className="page" style={{ maxWidth: 1240 }}>
      <div className="pagehead">
        <div>
          <a className="brand" href="/">Biz<span>Connect</span></a>
          <h1 style={{ fontFamily: "Manrope" }}>Marketplace layout planner</h1>
          <p className="muted">Design and preview the customer marketplace privately before deciding on a layout.</p>
        </div>
        <a className="btn secondary" href="/admin">Back to admin</a>
      </div>
      <div className="notice" style={{ marginBottom: 18 }}>
        <strong>Private design workspace.</strong> Changes here are only a saved draft on this device. They do not change the live customer marketplace or owner product listings.
      </div>
      {message && <div className="notice" role="status" style={{ marginBottom: 14 }}>{message}</div>}
      {error && <div className="notice error" role="alert" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="admin-planner-grid">
        <section className="panel" style={{ margin: 0 }}>
          <h2 style={{ fontFamily: "Manrope", marginTop: 0 }}>Layout controls</h2>
          <div className="field">
            <label htmlFor="market-title">Marketplace heading</label>
            <input id="market-title" maxLength={70} value={layout.title} onChange={e => update("title", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="market-subtitle">Short introduction</label>
            <textarea id="market-subtitle" rows={3} maxLength={180} value={layout.subtitle} onChange={e => update("subtitle", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="market-columns">Product columns</label>
            <select id="market-columns" value={layout.columns} onChange={e => update("columns", e.target.value as LayoutDraft["columns"])} style={{ padding: 12, border: "1px solid #dce5de", borderRadius: 10, background: "white" }}>
              <option value="2">2 columns</option><option value="3">3 columns</option><option value="4">4 columns</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="market-card-style">Product card style</label>
            <select id="market-card-style" value={layout.cardStyle} onChange={e => update("cardStyle", e.target.value as LayoutDraft["cardStyle"])} style={{ padding: 12, border: "1px solid #dce5de", borderRadius: 10, background: "white" }}>
              <option value="standard">Standard cards</option><option value="compact">Compact cards</option>
            </select>
          </div>
          <div style={{ display: "grid", gap: 10, margin: "18px 0" }}>
            <strong>Show on product cards</strong>
            {([
              ["showBusiness", "Business name"],
              ["showPrice", "Price"],
              ["showSize", "Size"],
              ["showDescription", "Description"],
              ["showHero", "Marketplace introduction banner"],
            ] as const).map(([key, label]) => (
              <label key={key} style={{ display: "flex", gap: 9, alignItems: "center", fontSize: 14 }}>
                <input type="checkbox" checked={layout[key]} onChange={e => update(key, e.target.checked)} /> {label}
              </label>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button className="btn" type="button" onClick={saveDraft}>Save draft</button>
            <button className="btn secondary" type="button" onClick={resetDraft}>Reset</button>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>Draft is stored in this browser on this device. It is not published.</p>
        </section>

        <section style={{ minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
            <h2 style={{ fontFamily: "Manrope", margin: 0 }}>Customer marketplace preview</h2>
            <span className="tag">Preview only</span>
          </div>
          <div style={{ background: "#f6f8f5", border: "1px solid #e5ebe6", borderRadius: 18, padding: "clamp(14px, 3vw, 26px)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 24 }}>
              <span className="brand">Biz<span>Connect</span></span>
              <span className="muted" style={{ fontSize: 12 }}>Customer view</span>
            </div>
            {layout.showHero && <div style={{ background: "#123d2e", color: "white", borderRadius: 18, padding: "clamp(20px, 4vw, 34px)", marginBottom: 24 }}>
              <div style={{ color: "#c9f36b", fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase" }}>BizConnect marketplace</div>
              <h2 style={{ font: "800 clamp(25px, 4vw, 38px)/1.1 Manrope", margin: "12px 0" }}>{layout.title || "Marketplace heading"}</h2>
              <p style={{ color: "#d4e4dc", margin: 0, lineHeight: 1.6 }}>{layout.subtitle}</p>
            </div>}
            {!layout.showHero && <h2 style={{ font: "800 28px Manrope", margin: "8px 0 20px" }}>{layout.title}</h2>}
            <div className="admin-preview-grid" style={{ gridTemplateColumns: "repeat(" + layout.columns + ", minmax(0, 1fr))", gap: layout.cardStyle === "compact" ? 9 : 14 }}>
              {sampleProducts.map(item => (
                <article key={item.id} style={{ background: "white", border: "1px solid #e5ebe6", borderRadius: 14, overflow: "hidden", minWidth: 0 }}>
                  {item.image_url ? <img src={item.image_url} alt={item.name} style={{ width: "100%", height: layout.cardStyle === "compact" ? 105 : 160, objectFit: "cover", display: "block" }} /> : <div style={{ height: layout.cardStyle === "compact" ? 105 : 160, display: "grid", placeItems: "center", background: "#eaf1eb", color: "#75877b", fontSize: 12 }}>Product photo</div>}
                  <div style={{ padding: layout.cardStyle === "compact" ? 9 : 13 }}>
                    {layout.showBusiness && <div style={{ color: "#6c7b74", fontSize: 11, overflowWrap: "anywhere" }}>{item.business_name || "Business name"}</div>}
                    <h3 style={{ font: "700 15px Manrope", margin: "7px 0", overflowWrap: "anywhere" }}>{item.name}</h3>
                    {layout.showPrice && <div style={{ color: "#087b55", font: "800 16px Manrope" }}>KES {Number(item.price_kes).toLocaleString("en-KE")}</div>}
                    {layout.showSize && item.size && <div style={{ color: "#6c7b74", fontSize: 12, marginTop: 5 }}>Size: {item.size}</div>}
                    {layout.showDescription && item.description && <p style={{ color: "#6c7b74", fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>{item.description}</p>}
                  </div>
                </article>
              ))}
            </div>
            {products.length === 0 && <p className="muted" style={{ fontSize: 12, marginTop: 14 }}>Sample cards are shown until real approved products are available.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
