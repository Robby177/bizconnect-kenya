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

type Business = {
  name: string;
  description: string;
  phone: string;
  location: string;
};

type ProductDraft = {
  name: string;
  description: string;
  price_kes: string;
  size: string;
  image_url: string;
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
    location: "",
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<ProductDraft>({
    name: "",
    description: "",
    price_kes: "",
    size: "",
    image_url: "",
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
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
    if (data.status === "not_registered") {
      const paymentResponse = await fetch("/api/owner/payment", { cache: "no-store" });
      const paymentData = await readJson(paymentResponse);
      setPaymentStatus(paymentData.status || "unpaid");
      if (paymentData.application) { setBusiness(paymentData.application); setPaymentPhone(paymentData.application.phone); } else if (paymentData.phone) { setPaymentPhone(paymentData.phone); setBusiness((current) => ({ ...current, phone: paymentData.phone })); }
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

  async function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (!imageFile) throw new Error("Please choose a product photo.");
      if (imageFile.size > 5 * 1024 * 1024) throw new Error("Image must be smaller than 5 MB.");
      if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type)) {
        throw new Error("Choose a JPG, PNG or WebP image.");
      }
      const uploadResponse = await fetch("/api/owner/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: imageFile.type, size: imageFile.size }),
      });
      const upload = await readJson(uploadResponse);
      const putResponse = await fetch(upload.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": imageFile.type },
        body: imageFile,
      });
      if (!putResponse.ok) throw new Error("Photo upload failed. Please try again.");
      const response = await fetch("/api/owner/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...product, image_url: upload.imageUrl }),
      });
      const data = await readJson(response);
      if (!data.product) throw new Error("The server did not return the saved product.");
      setProducts((current) => [data.product, ...current]);
      setProduct({ name: "", description: "", price_kes: "", size: "", image_url: "" });
      setImageFile(null);
      const fileInput = document.getElementById("product-image") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      setMessage("Product photo uploaded and product published successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save product.");
    } finally {
      setBusy(false);
    }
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
          <form onSubmit={startPayment}>
            <div className="field">
              <label htmlFor="business-name">Business name</label>
              <input id="business-name" required maxLength={120} value={business.name} onChange={(event) => setBusiness({ ...business, name: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="business-description">Business description (optional)</label>
              <textarea id="business-description" rows={3} maxLength={1000} value={business.description} onChange={(event) => setBusiness({ ...business, description: event.target.value })} />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="business-phone">M-Pesa phone number</label>
                <input id="business-phone" type="tel" required disabled={paymentStatus === "pending" || paymentStatus === "paid"} maxLength={40} value={business.phone} onChange={(event) => setBusiness({ ...business, phone: event.target.value })} placeholder="0712345678" />
              </div>
              <div className="field">
                <label htmlFor="business-location">Location (optional)</label>
                <input id="business-location" maxLength={120} value={business.location} onChange={(event) => setBusiness({ ...business, location: event.target.value })} placeholder="Town / County" />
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
            <form onSubmit={addProduct}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="product-name">Product name</label>
                  <input id="product-name" required maxLength={120} value={product.name} onChange={(event) => setProduct({ ...product, name: event.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="product-price">Price (KES)</label>
                  <input id="product-price" type="number" min="0.01" max="999999999" step="0.01" required value={product.price_kes} onChange={(event) => setProduct({ ...product, price_kes: event.target.value })} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="product-size">Size</label>
                <input id="product-size" required maxLength={80} placeholder="e.g. Small, Medium, Large, 500g" value={product.size} onChange={(event) => setProduct({ ...product, size: event.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="product-description">Description (optional)</label>
                <textarea id="product-description" rows={2} maxLength={1000} value={product.description} onChange={(event) => setProduct({ ...product, description: event.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="product-image">Upload product photo (required)</label>
                <input id="product-image" type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} />
                <small className="muted">JPG, PNG or WebP. Maximum file size: 5 MB.</small>
                {imageFile && <small className="muted">Selected: {imageFile.name}</small>}
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Publish product"}</button>
            </form>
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
