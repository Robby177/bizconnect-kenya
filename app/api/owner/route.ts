import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { normalizeKenyanPhone } from "@/lib/mpesa";

export const runtime = "nodejs";

export async function GET() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const profiles = await sql`
    select role, approval_status from profiles where user_id = ${user.id} limit 1
  `;
  if (!profiles.length || profiles[0].role !== "owner") {
    return NextResponse.json({ status: "not_registered" });
  }

  const businesses = await sql`
    select id, name, description, phone, location, application_payment_status
    from businesses where owner_user_id = ${user.id} limit 1
  `;
  if (!businesses.length) return NextResponse.json({ status: "not_registered" });

  const business = businesses[0];
  if (profiles[0].approval_status === "approved") {
    const products = await sql`
      select id, name, price_kes, is_available from products
      where business_id = ${business.id} order by created_at desc
    `;
    return NextResponse.json({ status: "approved", business, products });
  }
  if (business.application_payment_status !== "paid") {
    return NextResponse.json({ status: "payment_pending", business });
  }
  return NextResponse.json({ status: profiles[0].approval_status, business });
}

export async function POST(request: Request) {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  const phoneInput = String(body.phone ?? "").trim();
  const location = String(body.location ?? "").trim();
  if (!name || name.length > 120) return NextResponse.json({ error: "Enter a business name (maximum 120 characters)." }, { status: 400 });
  if (description.length > 1000 || phoneInput.length > 40 || location.length > 120) {
    return NextResponse.json({ error: "One or more business details are too long." }, { status: 400 });
  }

  let phone: string;
  try { phone = normalizeKenyanPhone(phoneInput); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid phone number." }, { status: 400 }); }

  const email = user.email.trim().toLowerCase();
  const existing = await sql`
    select role, approval_status from profiles where user_id = ${user.id} limit 1
  `;
  if (existing[0]?.role === "admin") return NextResponse.json({ error: "Administrator accounts cannot apply as business owners." }, { status: 403 });
  if (existing[0]?.role === "owner" && existing[0]?.approval_status === "suspended") {
    return NextResponse.json({ error: "This owner account is suspended. Contact BizConnect support." }, { status: 403 });
  }

  await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (${user.id}, ${email}, ${user.name || email}, 'owner', 'pending')
    on conflict (user_id) do update set role = 'owner',
      approval_status = case when profiles.role = 'owner' then profiles.approval_status else 'pending' end
  `;
  await sql`
    insert into businesses (owner_user_id, name, description, phone, location)
    values (${user.id}, ${name}, ${description}, ${phone}, ${location})
    on conflict (owner_user_id) do update set name = excluded.name,
      description = excluded.description, phone = excluded.phone, location = excluded.location
  `;

  const [existingBusiness] = await sql`
    select id from businesses where owner_user_id = ${user.id} limit 1
  `;
  const [profile] = await sql`
    select approval_status from profiles where user_id = ${user.id} limit 1
  `;
  if (profile?.approval_status === "approved") return NextResponse.json({ status: "approved" });
  if (existingBusiness) return NextResponse.json({ error: "An application already exists for this account." }, { status: 409 });

  const [paidPayment] = await sql`
    select id from business_application_payments
    where owner_user_id = ${user.id} and phone_number = ${phone}
      and status = 'paid' and consumed_at is null
    order by created_at desc limit 1
  `;
  if (!paidPayment) return NextResponse.json({ error: "Pay the KES 100 application fee and wait for Safaricom confirmation before applying." }, { status: 402 });

  await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (${user.id}, ${email}, ${user.name || email}, 'owner', 'pending')
    on conflict (user_id) do update set role = 'owner', approval_status = 'pending'
  `;
  const [business] = await sql`
    insert into businesses (owner_user_id, name, description, phone, location, application_payment_status)
    values (${user.id}, ${name}, ${description}, ${phone}, ${location}, 'paid')
    returning id
  `;
  await sql`
    update business_application_payments
    set business_id = ${business.id}, consumed_at = now()
    where id = ${paidPayment.id} and consumed_at is null and status = 'paid'
  `;
  return NextResponse.json({ status: "pending", message: "Your paid application has been submitted and is awaiting admin approval." });
}
