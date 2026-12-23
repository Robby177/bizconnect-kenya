import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const expectedToken = process.env.MPESA_CALLBACK_TOKEN;
  if (!expectedToken || request.nextUrl.searchParams.get("token") !== expectedToken) {
    return NextResponse.json({ error: "Unauthorized callback" }, { status: 401 });
  }

  let payload: any;
  try { payload = await request.json(); }
  catch { return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" }); }

  const callback = payload?.Body?.stkCallback;
  const checkoutId = String(callback?.CheckoutRequestID ?? "");
  if (!checkoutId) return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

  const resultCode = Number(callback?.ResultCode);
  const items = Array.isArray(callback?.CallbackMetadata?.Item) ? callback.CallbackMetadata.Item : [];
  const metadata = Object.fromEntries(items.map((item: any) => [String(item.Name), item.Value]));
  const amount = Number(metadata.Amount ?? 0);
  const receipt = metadata.MpesaReceiptNumber ? String(metadata.MpesaReceiptNumber) : null;
  const callbackPhone = metadata.PhoneNumber ? String(metadata.PhoneNumber) : null;
  const description = String(callback?.ResultDesc ?? "");

  const [payment] = await sql`
    select id, business_id, status, phone_number from business_application_payments
    where checkout_request_id = ${checkoutId} limit 1
  `;
  if (!payment || payment.status === "paid") {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }

  if (resultCode === 0 && amount === 100 && receipt && callbackPhone === payment.phone_number) {
    await sql`
      update business_application_payments set status = 'paid', result_code = 0,
        result_description = ${description}, mpesa_receipt_number = ${receipt}, updated_at = now()
      where id = ${payment.id}
    `;
    if (payment.business_id) {
      await sql`
        update businesses set application_payment_status = 'paid'
        where id = ${payment.business_id}
      `;
    }
  } else {
    await sql`
      update business_application_payments set status = 'failed', result_code = ${Number.isFinite(resultCode) ? resultCode : null},
        result_description = ${description || "Payment not completed"}, updated_at = now()
      where id = ${payment.id}
    `;
    if (payment.business_id) {
      await sql`
        update businesses set application_payment_status = 'failed'
        where id = ${payment.business_id} and application_payment_checkout_id = ${checkoutId}
      `;
    }
  }
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
