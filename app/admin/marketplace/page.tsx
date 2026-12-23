"use client";

import { useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Product = {
  id: string;
  name: string;
  description?: string | null;
  price_kes: string | number;
  size?: string | null;
  image_url?: string | null;
  business_name?: string | null;
  whatsapp_phone?: string | null;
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
  showWhatsApp: boolean;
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
  showWhatsApp: true,
};
const STORAGE_KEY = "bizconnect-admin-marketplace-layout-v1";

function readLayoutDraft(raw: string | null): LayoutDraft {
  if (!raw) return DEFAULT_LAYOUT;
  try {
    const value = JSON.parse(raw) as Partial<LayoutDraft>;
    return {
      title: typeof value.title === "string" ? value.title.slice(0, 70) : DEFAULT_LAYOUT.title,
      subtitle: typeof value.subtitle === "string" ? value.subtitle.slice(0, 180) : DEFAULT_LAYOUT.subtitle,
      columns: value.columns === "2" || value.columns === "4" ? value.columns : "3",
      cardStyle: value.cardStyle === "compact" ? "compact" : "standard",
      showBusiness: typeof value.showBusiness === "boolean" ? value.showBusiness : DEFAULT_LAYOUT.showBusiness,
      showPrice: typeof value.showPrice === "boolean" ? value.showPrice : DEFAULT_LAYOUT.showPrice,
      showSize: typeof value.showSize === "boolean" ? value.showSize : DEFAULT_LAYOUT.showSize,
      showDescription: typeof value.showDescription === "boolean" ? value.showDescription : DEFAULT_LAYOUT.showDescription,
      showHero: typeof value.showHero === "boolean" ? value.showHero : DEFAULT_LAYOUT.showHero,
      showWhatsApp: typeof value.showWhatsApp === "boolean" ? value.showWhatsApp : DEFAULT_LAYOUT.showWhatsApp,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function formatKes(value: string | number) {
  const parsed = typeof value === "number" ? value : Number(String(value).replace(/[ ,\t\n\r]/g, ""));
  return Number.isFinite(parsed) ? new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 }).format(parsed) : String(value || "—");
}

function safeImageUrl(value?: string | null) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export default function AdminMarketplaceDesigner() {
  const [authorized, setAuthorized] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsUnavailable, setProductsUnavailable] = useState(false);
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
          if (active) setAccessDenied(true);
          return;
        }
        const adminData = await adminResponse.json().catch(() => ({}));
        if (!adminResponse.ok) throw new Error(adminData.error || "Could not verify admin access.");

        if (active) {
          const saved = window.localStorage.getItem(STORAGE_KEY);
          setLayout(readLayoutDraft(saved));
        }

        const productResponse = await fetch("/api/products", { cache: "no-store" });
        const productData = await productResponse.json().catch(() => ({}));
        if (active) {
          if (productResponse.ok && Array.isArray(productData.products)) {
            setProducts(productData.products.filter((item: Product) => item && typeof item.id === "string" && typeof item.name === "string"));
          } else {
            setProductsUnavailable(true);
          }
          setAuthorized(true);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load the marketplace planner.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const previewProducts = useMemo(() => products.length ? products.slice(0, 8) : [
    { id: "sample-1", name: "Sample product", price_kes: 1200, size: "Medium", description: "A sample listing to help plan the layout.", business_name: "Sample business", whatsapp_phone: "254700000001" },
    { id: "sample-2", name: "Another product", price_kes: 850, size: "Large", description: "Product description preview.", business_name: "Local shop", whatsapp_phone: "254700000002" },
    { id: "sample-3", name: "Featured item", price_kes: 2000, size: "500g", description: "Preview how another item will appear.", business_name: "BizConnect seller", whatsapp_phone: "254700000003" },
  ] as Product[], [products]);

  function update<K extends keyof LayoutDraft>(key: K, value: LayoutDraft[K]) {
    setLayout(current => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  function saveDraft() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
      setMessage("Your layout draft has been saved on this device. Nothing has been published.");
      setError("");
    } catch {
      setError("Your browser could not save this draft. Check available device storage and try again.");
    }
  }

  function resetDraft() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setLayout(DEFAULT_LAYOUT);
      setMessage("Default layout restored. The live marketplace remains unchanged.");
      setError("");
    } catch {
      setError("Could not reset the saved draft in this browser.");
    }
  }

  if (loading) return <main className="page admin-planner-page"><div className="admin-planner-loading"><span className="admin-planner-spinner" />Checking admin access and loading your workspace…</div></main>;
  if (accessDenied) return (
    <main className="page admin-planner-page">
      <section className="admin-access-card">
        <div className="admin-planner-icon">🔒</div>
        <h1>Admin access required</h1>
        <p>This private design workspace is available only to the configured super administrator account.</p>
        <a className="btn secondary" href="/admin">Return to admin portal</a>
      </section>
    </main>
  );
  if (!authorized) return (
    <main className="page admin-planner-page">
      <div className="notice error" role="alert">{error || "We could not verify your admin access."}</div>
      <a className="btn secondary" href="/admin">Back to admin</a>
    </main>
  );

  return (
    <main className="page admin-planner-page">
      <header className="admin-planner-header">
        <div>
          <a className="brand" href="/">Biz<span>Connect</span></a>
          <div className="admin-planner-eyebrow">ADMIN WORKSPACE / MARKETPLACE</div>
          <h1>Marketplace designer</h1>
          <p>Shape the storefront experience and preview it before anything goes live.</p>
        </div>
        <a className="btn secondary" href="/admin">← Admin portal</a>
      </header>

      <div className="admin-planner-safety">
        <span className="admin-planner-safety-icon">✓</span>
        <div><strong>Private preview mode</strong><span>Your changes are saved only in this browser. This planner does not publish changes to the customer marketplace.</span></div>
      </div>

      {message && <div className="notice admin-planner-message" role="status" aria-live="polite">{message}</div>}
      {error && <div className="notice error admin-planner-message" role="alert">{error}</div>}
      {productsUnavailable && <div className="notice admin-planner-message" role="status">Live product data could not be loaded. Sample products are shown so you can still design the layout.</div>}

      <div className="admin-planner-grid">
        <section className="panel admin-planner-controls">
          <div className="admin-planner-section-heading"><div><span>01 / CUSTOMISE</span><h2>Storefront settings</h2></div><span className="admin-planner-pill">Draft</span></div>
          <div className="field">
            <label htmlFor="market-title">Marketplace heading</label>
            <input id="market-title" maxLength={70} value={layout.title} onChange={e => update("title", e.target.value)} placeholder="Discover products" />
            <small>{layout.title.length}/70 characters</small>
          </div>
          <div className="field">
            <label htmlFor="market-subtitle">Introduction text</label>
            <textarea id="market-subtitle" rows={3} maxLength={180} value={layout.subtitle} onChange={e => update("subtitle", e.target.value)} placeholder="A short welcome message for customers" />
            <small>{layout.subtitle.length}/180 characters</small>
          </div>
          <div className="admin-planner-two-fields">
            <div className="field">
              <label htmlFor="market-columns">Grid columns</label>
              <select id="market-columns" value={layout.columns} onChange={e => update("columns", e.target.value as LayoutDraft["columns"])}>
                <option value="2">2 columns</option><option value="3">3 columns</option><option value="4">4 columns</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="market-card-style">Card density</label>
              <select id="market-card-style" value={layout.cardStyle} onChange={e => update("cardStyle", e.target.value as LayoutDraft["cardStyle"])}>
                <option value="standard">Comfortable</option><option value="compact">Compact</option>
              </select>
            </div>
          </div>
          <div className="admin-planner-options">
            <div className="admin-planner-option-title">Visible information</div>
            {([
              ["showBusiness", "Business name"],
              ["showPrice", "Product price"],
              ["showSize", "Product size"],
              ["showDescription", "Product description"],
              ["showHero", "Welcome banner"],
              ["showWhatsApp", "WhatsApp chat button"],
            ] as const).map(([key, label]) => (
              <label className="admin-planner-toggle" key={key}>
                <span>{label}</span><input type="checkbox" checked={layout[key]} onChange={e => update(key, e.target.checked)} /><i aria-hidden="true" />
              </label>
            ))}
          </div>
          <div className="admin-planner-actions">
            <button className="btn" type="button" onClick={saveDraft}>Save draft</button>
            <button className="btn secondary" type="button" onClick={resetDraft}>Reset</button>
          </div>
          <p className="admin-planner-footnote">Saved locally on this device. You can safely experiment without affecting customers.</p>
        </section>

        <section className="admin-planner-preview-section">
          <div className="admin-planner-preview-heading"><div><span>02 / LIVE CANVAS</span><h2>Customer preview</h2></div><span className="admin-planner-preview-status"><i /> Preview only</span></div>
          <div className="admin-planner-browser">
            <div className="admin-planner-browser-bar"><div className="admin-planner-browser-dots"><i /><i /><i /></div><span>bizconnect-kenya.onrender.com</span><span className="admin-planner-lock">⌑</span></div>
            <div className="admin-planner-canvas">
              <div className="admin-planner-store-nav"><span className="brand">Biz<span>Connect</span></span><span>Marketplace</span></div>
              {layout.showHero && <div className="admin-planner-hero">
                <span>THE BIZCONNECT MARKETPLACE</span>
                <h2>{layout.title || "Your marketplace heading"}</h2>
                <p>{layout.subtitle || "Your introduction text will appear here."}</p>
                <div className="admin-planner-hero-mark">B</div>
              </div>}
              {!layout.showHero && <div className="admin-planner-no-hero"><h2>{layout.title || "Your marketplace heading"}</h2><p>{layout.subtitle}</p></div>}
              <div className="admin-planner-products-heading"><div><span>CURATED FOR YOU</span><h3>Explore products</h3></div><small>{products.length ? `${products.length} available` : "Sample listings"}</small></div>
              <div className="admin-preview-grid" style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` }} data-density={layout.cardStyle}>
                {previewProducts.map(item => {
                  const imageUrl = safeImageUrl(item.image_url);
                  return <article className="admin-planner-product" key={item.id}>
                    {imageUrl ? <img src={imageUrl} alt={item.name} loading="lazy" onError={e => { e.currentTarget.style.display = "none"; }} /> : <div className="admin-planner-product-placeholder"><span>◇</span><small>Product image</small></div>}
                    <div className="admin-planner-product-content">
                      {layout.showBusiness && <div className="admin-planner-business">{item.business_name || "Business name"}</div>}
                      <h4>{item.name}</h4>
                      {layout.showPrice && <div className="admin-planner-price">KES {formatKes(item.price_kes)}</div>}
                      {layout.showSize && item.size && <div className="admin-planner-size">Size: {item.size}</div>}
                      {layout.showDescription && item.description && <p className="admin-planner-description">{item.description}</p>}
                      {layout.showWhatsApp && item.whatsapp_phone && <span className="admin-planner-whatsapp-preview"><span aria-hidden="true">◉</span> Chat with owner on WhatsApp</span>}
                    </div>
                  </article>;
                })}
              </div>
              {!products.length && <p className="admin-planner-sample-note">Example listings are shown here. Real approved products will appear when available.</p>}
            </div>
          </div>
          <p className="admin-planner-caption">Preview uses current approved product listings where available. It is a design mock-up, not the published storefront.</p>
        </section>
      </div>
    </main>
  );
}
