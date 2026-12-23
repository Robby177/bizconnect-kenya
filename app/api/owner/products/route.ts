import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

export async function POST(request: Request) {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const profiles = await sql`
    select role, approval_status from profiles where user_id = ${user.id} limit 1
  `;
  if (!profiles.length || profiles[0].role !== "owner" || profiles[0].approval_status !== "approved") {
    return NextResponse.json({ error: "Approved business owner access required" }, { status: 403 });
  }

  const [business] = await sql`
    select id from businesses where owner_user_id = ${user.id} limit 1
  `;
  if (!business) return NextResponse.json({ error: "Business profile not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  const price = Number(body.price_kes);
  const size = String(body.size ?? "").trim();
  const image = String(body.image_url ?? "").trim();

  if (!name || name.length > 120) {
    return NextResponse.json({ error: "Enter a product name (maximum 120 characters)." }, { status: 400 });
  }
  if (!Number.isFinite(price) || price <= 0 || price > 999999999) {
    return NextResponse.json({ error: "Enter a valid price greater than zero." }, { status: 400 });
  }
  if (!size || size.length > 80) {
    return NextResponse.json({ error: "Enter a product size (maximum 80 characters)." }, { status: 400 });
  }
  if (description.length > 1000) {
    return NextResponse.json({ error: "Product description is too long." }, { status: 400 });
  }
  if (image) {
    try {
      const parsed = new URL(image);
      if (parsed.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      return NextResponse.json({ error: "Product image must be a valid HTTPS URL." }, { status: 400 });
    }
  }

  const [product] = await sql`
    insert into products (business_id, name, description, price_kes, size, image_url)
    values (${business.id}, ${name}, ${description}, ${price}, ${size}, ${image})
    returning id, name, description, price_kes, size, image_url, is_available
  `;
  return NextResponse.json({ product }, { status: 201 });
}
