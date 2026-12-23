import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { normalizeKenyanPhone } from "@/lib/mpesa";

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

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  let whatsappPhone: string;
  try { whatsappPhone = normalizeKenyanPhone(String(body.whatsapp_phone ?? "")); }
  catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Enter a valid Kenyan WhatsApp number." }, { status: 400 });
  }

  const [business] = await sql`
    update businesses set whatsapp_phone = ${whatsappPhone}
    where owner_user_id = ${user.id}
    returning whatsapp_phone
  `;
  if (!business) return NextResponse.json({ error: "Business profile not found" }, { status: 404 });

  return NextResponse.json({ whatsapp_phone: business.whatsapp_phone });
}
