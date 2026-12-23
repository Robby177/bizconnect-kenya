import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

async function isAdmin() {
  const { data } = await auth.getSession();
  const user = data?.user;
  const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!user || !configuredEmail || user.email.trim().toLowerCase() !== configuredEmail) return false;
  await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (${user.id}, ${configuredEmail}, ${user.name || configuredEmail}, 'admin', 'approved')
    on conflict (user_id) do update set email = excluded.email, full_name = excluded.full_name,
      role = 'admin', approval_status = 'approved'
  `;
  return true;
}

export async function GET() {
  if (!await isAdmin()) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  const owners = await sql`
    select p.user_id, p.email, p.full_name, p.approval_status,
      b.name as business_name, b.created_at, b.phone, b.location,
      b.application_payment_status
    from profiles p join businesses b on b.owner_user_id = p.user_id
    where p.role = 'owner' and p.approval_status = 'pending'
      and b.application_payment_status = 'paid'
    order by b.created_at asc
  `;
  return NextResponse.json({ owners });
}

export async function PATCH(request: Request) {
  if (!await isAdmin()) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }
  const userId = String(body.user_id ?? "").trim();
  if (!userId || body.action !== "approve") return NextResponse.json({ error: "Invalid approval request" }, { status: 400 });

  const [owner] = await sql`
    update profiles set approval_status = 'approved'
    where user_id = ${userId} and role = 'owner' and approval_status = 'pending'
      and exists (select 1 from businesses b where b.owner_user_id = profiles.user_id and b.application_payment_status = 'paid')
    returning user_id
  `;
  if (!owner) return NextResponse.json({ error: "No paid, pending owner application was found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
