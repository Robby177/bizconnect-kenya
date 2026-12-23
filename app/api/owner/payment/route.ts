import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { initiateBizConnectFee, normalizeKenyanPhone } from "@/lib/mpesa";

export const runtime = "nodejs";

async function currentUser() {
  const { data } = await auth.getSession();
  return data?.user ?? null;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const [payment] = await sql`
    select status, phone_number, business_name, business_description, business_location from business_application_payments
    where owner_user_id = ${user.id} and business_id is null and consumed_at is null
    order by case status when 'paid' then 0 when 'pending' then 1 else 2 end, created_at desc limit 1
  `;
  return NextResponse.json({ status: payment?.status || "unpaid", phone: payment?.phone_number || null, application: payment?.business_name ? { name: payment.business_name, description: payment.business_description || "", phone: payment.phone_number, location: payment.business_location || "" } : null });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  let phone: string;
  try { phone = normalizeKenyanPhone(String(body.phone ?? "")); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid phone number." }, { status: 400 }); }

  const application = body.application && typeof body.application === "object" ? body.application as Record<string, unknown> : {};
  const businessName = String(application.name ?? "").trim();
  const businessDescription = String(application.description ?? "").trim();
  const businessLocation = String(application.location ?? "").trim();
  if (!businessName || businessName.length > 120 || businessDescription.length > 1000 || businessLocation.length > 120) {
    return NextResponse.json({ error: "Please complete a valid business application before paying." }, { status: 400 });
  }

  const [profile] = await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (${user.id}, ${user.email.trim().toLowerCase()}, ${user.name || user.email}, 'customer', 'approved')
    on conflict (user_id) do update set email = excluded.email
    returning user_id
  `;
  const [latest] = await sql`
    select id, status from business_application_payments
    where owner_user_id = ${profile.user_id} and business_id is null and consumed_at is null
    order by case status when 'paid' then 0 when 'pending' then 1 else 2 end, created_at desc limit 1
  `;
  if (latest?.status === "paid" || latest?.status === "pending") {
    await sql`update business_application_payments set business_name = ${businessName}, business_description = ${businessDescription}, business_location = ${businessLocation}, updated_at = now() where id = ${latest.id} and consumed_at is null`;
    return NextResponse.json({ status: latest.status, message: latest.status === "paid" ? "Your KES 100 payment is already confirmed. Verify payment to submit your saved application." : "A payment prompt is already pending. Complete it on your phone, then verify payment." });
  }

  const accountReference = `BIZ${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const [payment] = await sql`
    insert into business_application_payments (owner_user_id, business_id, amount_kes, phone_number, account_reference, status, business_name, business_description, business_location)
    values (${user.id}, null, 100, ${phone}, ${accountReference}, 'initiated', ${businessName}, ${businessDescription}, ${businessLocation})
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
    return NextResponse.json({ status: "pending", message: "M-Pesa prompt sent. Enter your PIN to pay KES 100, then tap verify payment." });
  } catch (error) {
    await sql`
      update business_application_payments set status = 'failed',
        result_description = ${error instanceof Error ? error.message : "STK request failed"}, updated_at = now()
      where id = ${payment.id}
    `;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not start M-Pesa payment." }, { status: 502 });
  }
}
