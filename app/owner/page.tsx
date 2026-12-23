"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Product = {
  id: string;
  name: string;
  price_kes: string;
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
      if (paymentData.phone) { setPaymentPhone(paymentData.phone); setBusiness((current) => ({ ...current, phone: paymentData.phone })); }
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
        body: JSON.stringify({ phone: paymentPhone }),
      });
      const data = await readJson(response);
      setPaymentStatus(data.status || "pending");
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
      if (data.phone) { setPaymentPhone(data.phone); setBusiness((current) => ({ ...current, phone: data.phone })); }
      setMessage(data.status === "paid"
        ? "Payment confirmed. Your business application form is now unlocked."
        : data.status === "pending"
          ? "Payment is not confirmed yet. Complete the M-Pesa prompt and check again."
          : "No successful payment found yet. You can request another M-Pesa prompt.");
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
      setProduct({ name: "", description: "", price_kes: "", image_url: "" });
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
      ) : status === "not_registered" && paymentStatus !== "paid" ? (
        <section className="panel">
          <span className="tag">Step 1 of 2 · Payment required</span>
          <h2>Pay KES 100 before applying</h2>
          <p className="muted">Pay the one-time, non-refundable KES 100 business listing application fee first. After Safaricom confirms payment, the application form will unlock.</p>
          <form onSubmit={startPayment}>
            <div className="field">
              <label htmlFor="prepay-phone">M-Pesa phone number</label>
              <input id="prepay-phone" type="tel" required maxLength={40} value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value)} placeholder="0712345678" />
            </div>
            <button className="btn" type="submit" disabled={busy}>{busy ? "Sending M-Pesa prompt…" : "Pay KES 100 to continue"}</button>
          </form>
          {paymentStatus === "pending" && <p className="muted">A payment request is pending. Enter your M-Pesa PIN on your phone.</p>}
          {paymentStatus === "failed" && <p className="muted">The last payment was not completed. You can request a new prompt.</p>}
          <button className="btn secondary" type="button" disabled={busy} onClick={checkPayment}>I've paid — verify payment</button>
        </section>
      ) : status === "not_registered" && paymentStatus === "paid" ? (
        <section className="panel">
          <span className="tag">Step 2 of 2 · Payment confirmed</span>
          <h2>Apply to list your business</h2>
          <p className="muted">Your KES 100 payment is confirmed. Complete the form below to submit your business for admin review.</p>
          <form onSubmit={apply}>
            <div className="field">
              <label htmlFor="business-name">Business name</label>
              <input id="business-name" required maxLength={120} value={business.name} onChange={(event) => setBusiness({ ...business, name: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="business-description">Business description</label>
              <textarea id="business-description" rows={3} maxLength={1000} value={business.description} onChange={(event) => setBusiness({ ...business, description: event.target.value })} />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor="business-phone">M-Pesa phone number</label>
                <input id="business-phone" type="tel" required maxLength={40} value={business.phone} onChange={(event) => setBusiness({ ...business, phone: event.target.value })} placeholder="0712345678" />
              </div>
              <div className="field">
                <label htmlFor="business-location">Location</label>
                <input id="business-location" maxLength={120} value={business.location} onChange={(event) => setBusiness({ ...business, location: event.target.value })} placeholder="Town / County" />
              </div>
            </div>
            <p className="muted">Your payment has already been confirmed. Submitting this form sends your application to the BizConnect admin for review.</p>
            <button className="btn" type="submit" disabled={busy}>{busy ? "Submitting application…" : "Submit business application"}</button>
          </form>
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
                  <strong>{item.name}</strong>
                  <div className="muted">KES {Number(item.price_kes).toLocaleString("en-KE")}</div>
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
