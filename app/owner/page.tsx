"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Product = {
  id: string;
  name: string;
  price_kes: string;
  size: string;
  description: string;
  image_url: string;
  is_available: boolean;
};

type MarketplaceProduct = {
  id: string;
  name: string;
  description?: string | null;
  price_kes: string | number;
  size?: string | null;
  image_url?: string | null;
  business_name?: string | null;
  whatsapp_phone?: string | null;
};

type Business = {
  name: string;
  description: string;
  phone: string;
  whatsapp_phone: string;
  location: string;
};

type ProductDraft = {
  key: number;
  name: string;
  description: string;
  price_kes: string;
  size: string;
  imageFile: File | null;
};

async function readJson(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export default function Owner() {
  const [status, setStatus] = useState("loading");
  const [business, setBusiness] = useState<Business>({
    name: "",
    description: "",
    phone: "",
    whatsapp_phone: "",
    location: "",
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [marketplaceProducts, setMarketplaceProducts] = useState<MarketplaceProduct[]>([]);
  const [selectedOrderProduct, setSelectedOrderProduct] = useState<MarketplaceProduct | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerLocation, setCustomerLocation] = useState("");
  const [orderQuantity, setOrderQuantity] = useState("1");
  const [productForms, setProductForms] = useState<ProductDraft[]>([
    { key: 1, name: "", description: "", price_kes: "", size: "", imageFile: null },
  ]);
  const [nextProductKey, setNextProductKey] = useState(2);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("unpaid");
  const [paymentPhone, setPaymentPhone] = useState("");

  async function load() {
    setMessage("");
    const session = await authClient.getSession();
    if (!session.data?.user) {
      window.location.replace("/auth/sign-in");
      return;
    }

    const profileResponse = await fetch("/api/profile", { method: "POST" });
    await readJson(profileResponse);

    const response = await fetch("/api/owner", { cache: "no-store" });
    const data = await readJson(response);

    if (!data.status) {
      throw new Error("The owner service returned an unexpected response. Please refresh.");
    }

    if (data.business) setBusiness(data.business);
    if (Array.isArray(data.products)) setProducts(data.products);
    setStatus(data.status);
    if (data.status === "approved") {
      try {
        const marketplaceResponse = await fetch("/api/products", { cache: "no-store" });
        const marketplaceData = await readJson(marketplaceResponse);
        setMarketplaceProducts(Array.isArray(marketplaceData.products) ? marketplaceData.products : []);
      } catch {
        setMarketplaceProducts([]);
      }
    }
    if (data.status === "not_registered") {
      const paymentResponse = await fetch("/api/owner/payment", { cache: "no-store" });
      const paymentData = await readJson(paymentResponse);
      setPaymentStatus(paymentData.status || "unpaid");
      // Keep application inputs blank on a fresh visit. Saved details remain server-side
      // and are only used after the applicant explicitly verifies a successful payment.
      if (paymentData.phone) setPaymentPhone(paymentData.phone);
    }
  }

  useEffect(() => {
    load().catch((error) => {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not load your owner account. Please try again.");
    });
  }, []);

  async function startPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/owner/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: business.phone, application: business }),
      });
      const data = await readJson(response);
      setPaymentStatus(data.status || "pending");
      setPaymentPhone(business.phone);
      setMessage(data.message || "M-Pesa prompt sent. Complete payment, then check status.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start payment.");
    } finally {
      setBusy(false);
    }
  }

  async function checkPayment() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/owner/payment", { cache: "no-store" });
      const data = await readJson(response);
      setPaymentStatus(data.status || "unpaid");
      const application = data.application || { ...business, phone: data.phone || business.phone };
      if (data.application) setBusiness(data.application);
      if (data.phone) setPaymentPhone(data.phone);
      if (data.status === "paid") {
        const submitResponse = await fetch("/api/owner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(application),
        });
        const submitted = await readJson(submitResponse);
        setStatus(submitted.status || "pending");
        setMessage(submitted.message || "Payment confirmed and your application has been submitted for review.");
      } else {
        setMessage(data.status === "pending"
          ? "Payment is not confirmed yet. Complete the M-Pesa prompt and check again."
          : "No successful payment found yet. You can request another M-Pesa prompt.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not check payment.");
    } finally {
      setBusy(false);
    }
  }

  async function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(business),
      });
      const data = await readJson(response);
      setStatus(data.status || "pending");
      setMessage(
        data.status === "approved"
          ? "Your business details have been updated."
          : data.message || "M-Pesa prompt requested. Complete payment to submit your application."
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit your application.");
    } finally {
      setBusy(false);
    }
  }

  function addProductBox() {
    setProductForms((current) => [...current, {
      key: nextProductKey,
      name: "",
      description: "",
      price_kes: "",
      size: "",
      imageFile: null,
    }]);
    setNextProductKey((current) => current + 1);
    setMessage("");
  }

  function updateProductBox(key: number, patch: Partial<Omit<ProductDraft, "key">>) {
    setProductForms((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  function removeProductBox(key: number) {
    setProductForms((current) => current.length > 1 ? current.filter((item) => item.key !== key) : current);
  }

  async function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const completedKeys: number[] = [];
    const savedProducts: Product[] = [];
    const failures: string[] = [];
    try {
      for (const item of productForms) {
        try {
          if (!item.name.trim()) throw new Error("Enter a product name.");
          if (!item.price_kes || !Number.isFinite(Number(item.price_kes)) || Number(item.price_kes) <= 0) throw new Error("Enter a valid price above zero.");
          if (!item.size.trim()) throw new Error("Enter the product size.");
          if (!item.imageFile) throw new Error("Choose a product photo.");
          if (item.imageFile.size > 5 * 1024 * 1024) throw new Error("Photo must be smaller than 5 MB.");
          if (!["image/jpeg", "image/png", "image/webp"].includes(item.imageFile.type)) throw new Error("Choose a JPG, PNG or WebP photo.");

          const uploadResponse = await fetch("/api/owner/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contentType: item.imageFile.type, size: item.imageFile.size }),
          });
          const upload = await readJson(uploadResponse);
          const putResponse = await fetch(upload.uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": item.imageFile.type },
            body: item.imageFile,
          });
          if (!putResponse.ok) throw new Error("Photo upload failed.");
          const response = await fetch("/api/owner/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: item.name.trim(),
              description: item.description.trim(),
              price_kes: item.price_kes,
              size: item.size.trim(),
              image_url: upload.imageUrl,
            }),
          });
          const data = await readJson(response);
          if (!data.product) throw new Error("The server did not return the saved product.");
          savedProducts.push(data.product);
          completedKeys.push(item.key);
        } catch (error) {
          failures.push(`Box ${productForms.findIndex((entry) => entry.key === item.key) + 1}: ${error instanceof Error ? error.message : "Could not save this product."}`);
        }
      }
      if (savedProducts.length) {
        setProducts((current) => [...savedProducts, ...current]);
        setProductForms((current) => current.filter((item) => !completedKeys.includes(item.key)));
      }
      if (failures.length) {
        setMessage(`${savedProducts.length} product(s) published. Please correct: ${failures.join(" ")}`);
      } else {
        setMessage(`${savedProducts.length} product(s) published successfully.`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveWhatsApp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/owner/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsapp_phone: business.whatsapp_phone }),
      });
      const data = await readJson(response);
      setBusiness((current) => ({ ...current, whatsapp_phone: data.whatsapp_phone }));
      setMessage("WhatsApp contact saved. Customers can now chat with your business.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save WhatsApp contact.");
    } finally {
      setBusy(false);
    }
  }

  function sendOrderForCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrderProduct?.whatsapp_phone) {
      setMessage("This seller has not added a WhatsApp contact yet.");
      return;
    }
    const name = customerName.trim();
    const rawPhone = customerPhone.trim().replace(/\D/g, "");
    const phone = rawPhone.startsWith("0") ? "254" + rawPhone.slice(1) : rawPhone.startsWith("254") ? rawPhone : rawPhone;
    const quantity = Number(orderQuantity);
    if (!name || name.length > 100) {
      setMessage("Enter the customer's name (maximum 100 characters).");
      return;
    }
    if (!/^254\d{9}$/.test(phone)) {
      setMessage("Enter a valid Kenyan customer phone number, for example 0712345678.");
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      setMessage("Choose a quantity from 1 to 999.");
      return;
    }
    const price = Number(selectedOrderProduct.price_kes);
    const total = price * quantity;
    if (!Number.isFinite(total) || total <= 0) {
      setMessage("This product has an invalid price. Please try another listing.");
      return;
    }
    const message = [
      "Hello, I am placing an order on behalf of a customer through BizConnect Kenya.",
      "Customer: " + name,
      "Customer phone: +" + phone,
      "Product: " + selectedOrderProduct.name,
      "Business: " + (selectedOrderProduct.business_name || "BizConnect seller"),
      "Quantity: " + quantity,
      "Unit price: KES " + price.toLocaleString("en-KE"),
      "Estimated total: KES " + total.toLocaleString("en-KE"),
      customerLocation.trim() ? "Delivery / collection location: " + customerLocation.trim() : "",
      "Please confirm availability, delivery and payment arrangements with the customer."
    ].filter(Boolean).join("\n");
    const sellerPhone = selectedOrderProduct.whatsapp_phone.replace(/\D/g, "");
    const url = "https://wa.me/" + sellerPhone + "?text=" + encodeURIComponent(message);
    window.open(url, "_blank", "noopener,noreferrer");
    setMessage("Order details prepared for the seller in WhatsApp. Confirm the order with the seller before promising delivery or payment.");
    setSelectedOrderProduct(null);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerLocation("");
    setOrderQuantity("1");
  }

  async function signOut() {
    setBusy(true);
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
          <h1 style={{ fontFamily: "Manrope" }}>Business owner portal</h1>
          <p className="muted">Your shop, your products, your control.</p>
        </div>
        <button className="btn secondary" type="button" disabled={busy} onClick={signOut}>Sign out</button>
      </div>

      {message && <div className={status === "error" ? "notice error" : "notice"} role={status === "error" ? "alert" : "status"}>{message}</div>}

      {status === "loading" ? (
        <p>Loading your workspace…</p>
      ) : status === "error" ? (
        <section className="panel">
          <h2>We couldn't load your workspace</h2>
          <p className="muted">Your application and products have not been changed. Try loading the page again.</p>
          <button className="btn" type="button" onClick={() => {
            setStatus("loading");
            load().catch((error) => {
              setStatus("error");
              setMessage(error instanceof Error ? error.message : "Could not load your owner account.");
            });
          }}>Try again</button>
        </section>
      ) : status === "not_registered" ? (
        <section className="panel">
          <span className="tag">Business owner application</span>
          <h2>Tell us about your business</h2>
          <p className="muted">Complete the application form first. When you continue, we'll send a KES 100 M-Pesa payment request to your phone. Your application is submitted only after payment is confirmed.</p>
          <form onSubmit={startPayment} autoComplete="off">
            <div className="field">
              <label htmlFor="business-name">Business name</label>
              <input id="business-name" name="bizconnect-business-name" autoComplete="off" required maxLength={120} value={business.name} onChange={(event) => setBusiness({ ...business, name: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="business-description">Business description (optional)</label>
              <textarea id="business-description" name="bizconnect-business-description" autoComplete="off" rows={3} maxLength={1000} value={business.description} onChange={(event) => setBusiness({ ...business, description: event.target.value })} />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="business-phone">M-Pesa phone number</label>
                <input id="business-phone" name="bizconnect-mpesa-phone" type="tel" autoComplete="off" required disabled={paymentStatus === "pending" || paymentStatus === "paid"} maxLength={40} value={business.phone} onChange={(event) => setBusiness({ ...business, phone: event.target.value })} placeholder="0712345678" />
              </div>
              <div className="field">
                <label htmlFor="business-location">Location (optional)</label>
                <input id="business-location" name="bizconnect-business-location" autoComplete="off" maxLength={120} value={business.location} onChange={(event) => setBusiness({ ...business, location: event.target.value })} placeholder="Town / County" />
              </div>
            </div>
            <div className="notice">
              <strong>Application fee: KES 100</strong>
              <p className="muted">After you continue, an M-Pesa STK prompt will appear on the phone number above. Enter your PIN to pay.</p>
            </div>
            <button className="btn" type="submit" disabled={busy}>{busy ? "Sending payment request…" : paymentStatus === "pending" ? "Resume KES 100 payment" : "Continue to KES 100 payment"}</button>
          </form>
          {paymentStatus === "pending" && <p className="muted">Payment request pending. Complete the M-Pesa prompt, then tap below to verify and submit your application.</p>}
          {paymentStatus === "failed" && <p className="muted">The previous payment was not completed. You can try again.</p>}
          <button className="btn secondary" type="button" disabled={busy} onClick={checkPayment}>I've paid — verify and submit application</button>
        </section>
      ) : status === "pending" ? (
        <section className="panel">
          <span className="tag">Pending approval</span>
          <h2>Your application is being reviewed</h2>
          <p className="muted">You will be able to add products once the BizConnect administrator approves your business.</p>
        </section>
      ) : status === "suspended" ? (
        <div className="notice error">Your owner account is suspended. Please contact BizConnect support.</div>
      ) : status === "approved" ? (
        <>
          <section className="panel">
            <h2>{business.name || "Your business"}</h2>
            <p className="muted">Add goods to your shop. Customers will see approved, available products in the marketplace.</p>
            <div className="owner-whatsapp-card">
              <div>
                <span className="owner-product-box-number">CUSTOMER CONTACT</span>
                <h3>Connect your WhatsApp</h3>
                <p className="muted">Add the WhatsApp number customers should use to ask questions and place orders. Use a Kenyan mobile number.</p>
              </div>
              <form className="owner-whatsapp-form" onSubmit={saveWhatsApp}>
                <div className="field">
                  <label htmlFor="owner-whatsapp">WhatsApp number</label>
                  <input id="owner-whatsapp" type="tel" inputMode="tel" required maxLength={40} placeholder="0712345678 or +254712345678" value={business.whatsapp_phone || ""} onChange={(event) => setBusiness((current) => ({ ...current, whatsapp_phone: event.target.value }))} />
                </div>
                <button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Save WhatsApp contact"}</button>
              </form>
              <small className="muted">Your WhatsApp number will appear as a chat button on your product listings.</small>
            </div>
            <form onSubmit={addProduct}>
              <div className="owner-product-boxes">
                {productForms.map((item, index) => (
                  <section className="owner-product-box" key={item.key}>
                    <div className="owner-product-box-heading">
                      <div><span className="owner-product-box-number">PRODUCT {String(index + 1).padStart(2, "0")}</span><h3>Product details</h3></div>
                      {productForms.length > 1 && <button className="btn secondary owner-remove-product" type="button" disabled={busy} onClick={() => removeProductBox(item.key)}>Remove</button>}
                    </div>
                    <div className="grid2">
                      <div className="field">
                        <label htmlFor={`product-name-${item.key}`}>Product name</label>
                        <input id={`product-name-${item.key}`} required maxLength={120} value={item.name} onChange={(event) => updateProductBox(item.key, { name: event.target.value })} />
                      </div>
                      <div className="field">
                        <label htmlFor={`product-price-${item.key}`}>Price (KES)</label>
                        <input id={`product-price-${item.key}`} type="number" min="0.01" max="999999999" step="0.01" required value={item.price_kes} onChange={(event) => updateProductBox(item.key, { price_kes: event.target.value })} />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor={`product-size-${item.key}`}>Size</label>
                      <input id={`product-size-${item.key}`} required maxLength={80} placeholder="e.g. Small, Medium, Large, 500g" value={item.size} onChange={(event) => updateProductBox(item.key, { size: event.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`product-description-${item.key}`}>Description (optional)</label>
                      <textarea id={`product-description-${item.key}`} rows={2} maxLength={1000} value={item.description} onChange={(event) => updateProductBox(item.key, { description: event.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`product-image-${item.key}`}>Upload product photo (required)</label>
                      <input id={`product-image-${item.key}`} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => updateProductBox(item.key, { imageFile: event.target.files?.[0] ?? null })} />
                      <small className="muted">JPG, PNG or WebP. Maximum 5 MB.</small>
                      {item.imageFile && <small className="muted">Selected: {item.imageFile.name}</small>}
                    </div>
                  </section>
                ))}
              </div>
              <div className="owner-product-form-actions">
                <button className="btn secondary" type="button" disabled={busy} onClick={addProductBox}>+ Add another product box</button>
                <button className="btn" type="submit" disabled={busy}>{busy ? "Publishing products…" : `Publish ${productForms.length} product(s)`}</button>
              </div>
              <p className="muted owner-product-hint">Each box creates a separate product listing. You can add several products and publish them together.</p>
            </form>
          </section>
          <section className="panel">
            <div className="pagehead" style={{ marginBottom: 12 }}>
              <div>
                <h2>Customer marketplace</h2>
                <p className="muted">Browse products from other BizConnect businesses and place an order on behalf of a customer.</p>
              </div>
              <a className="btn secondary" href="/shop">Open full marketplace</a>
            </div>
            {marketplaceProducts.length === 0 ? (
              <p className="muted">No marketplace products are available right now. Try again later or open the full marketplace.</p>
            ) : (
              <div className="productgrid">
                {marketplaceProducts.map((item) => (
                  <article className="product" key={item.id}>
                    {item.image_url ? <img src={item.image_url} alt={item.name} /> : <div className="notice muted">Product image unavailable</div>}
                    <div className="productbody">
                      <div className="muted">{item.business_name || "BizConnect business"}</div>
                      <h3>{item.name}</h3>
                      {item.size && <p className="muted">Size: {item.size}</p>}
                      {item.description && <p className="muted">{item.description}</p>}
                      <strong className="price">KES {Number(item.price_kes).toLocaleString("en-KE")}</strong>
                      <button className="btn" type="button" disabled={!item.whatsapp_phone} onClick={() => { setSelectedOrderProduct(item); setMessage(""); }}>
                        {item.whatsapp_phone ? "Order for a customer" : "Seller contact unavailable"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {selectedOrderProduct && (
              <form className="panel" onSubmit={sendOrderForCustomer} style={{ marginTop: 18 }}>
                <h3>Order for a customer</h3>
                <p className="muted">{selectedOrderProduct.name} · {selectedOrderProduct.business_name || "BizConnect seller"}</p>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="market-customer-name">Customer name</label>
                    <input id="market-customer-name" required maxLength={100} value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="market-customer-phone">Customer phone</label>
                    <input id="market-customer-phone" type="tel" inputMode="tel" required maxLength={20} placeholder="0712345678" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} />
                  </div>
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="market-order-quantity">Quantity</label>
                    <input id="market-order-quantity" type="number" min="1" max="999" step="1" required value={orderQuantity} onChange={(event) => setOrderQuantity(event.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="market-customer-location">Delivery / collection location (optional)</label>
                    <input id="market-customer-location" maxLength={160} value={customerLocation} onChange={(event) => setCustomerLocation(event.target.value)} />
                  </div>
                </div>
                <p className="muted">The order message will be sent to the seller's WhatsApp. The seller must confirm stock, delivery and payment with the customer.</p>
                <div className="owner-product-form-actions">
                  <button className="btn secondary" type="button" onClick={() => setSelectedOrderProduct(null)}>Cancel</button>
                  <button className="btn" type="submit">Continue to seller on WhatsApp</button>
                </div>
              </form>
            )}
          </section>
          <section className="panel">
            <h2>Your products</h2>
            {products.length === 0 ? (
              <p className="muted">You have not added any goods yet.</p>
            ) : products.map((item) => (
              <div className="listrow" key={item.id}>
                <div>
                  {item.image_url && <img src={item.image_url} alt={item.name} style={{ width: 112, height: 88, objectFit: "cover", borderRadius: 10, display: "block", marginBottom: 8 }} />}
                  <strong>{item.name}</strong>
                  <div className="muted">KES {Number(item.price_kes).toLocaleString("en-KE")} · Size: {item.size}</div>
                  {item.description && <p className="muted">{item.description}</p>}
                </div>
                <span className="tag">{item.is_available ? "Available" : "Hidden"}</span>
              </div>
            ))}
          </section>
        </>
      ) : (
        <div className="notice error">Your account returned an unknown status. Please contact BizConnect support.</div>
      )}
    </main>
  );
}
