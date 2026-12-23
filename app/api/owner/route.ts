import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { initiateBizConnectFee, normalizeKenyanPhone } from "@/lib/mpesa";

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

  const [business] = await sql`
    select id, application_payment_status from businesses where owner_user_id = ${user.id} limit 1
  `;
  const [profile] = await sql`
    select approval_status from profiles where user_id = ${user.id} limit 1
  `;
  if (profile.approval_status === "approved") return NextResponse.json({ status: "approved" });
  if (business.application_payment_status === "paid") return NextResponse.json({ status: "pending", message: "Payment is confirmed. Your application is awaiting admin approval." });

  const accountReference = `BIZ${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const [payment] = await sql`
    insert into business_application_payments (owner_user_id, business_id, amount_kes, phone_number, account_reference, status)
    values (${user.id}, ${business.id}, 100, ${phone}, ${accountReference}, 'initiated')
    returning id
  `;
  try {
    const stk = await initiateBizConnectFee(phone, accountReference);
    await sql`
      update business_application_payments
      set merchant_request_id = ${stk.merchantRequestId}, checkout_request_id = ${stk.checkoutRequestId},
          status = 'pending', updated_at = now()
      where id = ${payment.id}
    `;
    await sql`
      update businesses set application_payment_status = 'pending',
        application_payment_checkout_id = ${stk.checkoutRequestId}
      where id = ${business.id}
    `;
    return NextResponse.json({ status: "payment_pending", message: "M-Pesa payment prompt sent. Enter your M-Pesa PIN to pay KES 100, then check your application status." });
  } catch (error) {
    await sql`update business_application_payments set status = 'failed', result_description = ${error instanceof Error ? error.message : "STK request failed"}, updated_at = now() where id = ${payment.id}`;
    await sql`update businesses set application_payment_status = 'failed' where id = ${business.id}`;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not start M-Pesa payment." }, { status: 502 });
  }
}
