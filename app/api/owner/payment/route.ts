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
    select status, phone_number from business_application_payments
    where owner_user_id = ${user.id} and business_id is null and consumed_at is null
    order by created_at desc limit 1
  `;
  return NextResponse.json({ status: payment?.status || "unpaid", phone: payment?.phone_number || null });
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

  const [profile] = await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (${user.id}, ${user.email.trim().toLowerCase()}, ${user.name || user.email}, 'customer', 'approved')
    on conflict (user_id) do update set email = excluded.email
    returning user_id
  `;
  const [latest] = await sql`
    select id, status from business_application_payments
    where owner_user_id = ${profile.user_id} and business_id is null and consumed_at is null
    order by created_at desc limit 1
  `;
  if (latest?.status === "paid") return NextResponse.json({ status: "paid", message: "Your KES 100 payment is already confirmed. Continue with your application." });
  if (latest?.status === "pending") return NextResponse.json({ status: "pending", message: "A payment prompt is already pending. Complete it on your phone, then verify payment." });

  const accountReference = `BIZ${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const [payment] = await sql`
    insert into business_application_payments (owner_user_id, business_id, amount_kes, phone_number, account_reference, status)
    values (${user.id}, null, 100, ${phone}, ${accountReference}, 'initiated')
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
