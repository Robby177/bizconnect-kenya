import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

export async function POST() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const email = user.email.trim().toLowerCase();
  const isSuperAdmin =
    email === process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

  await sql`
    insert into profiles (user_id, email, full_name, role, approval_status)
    values (
      ${user.id},
      ${email},
      ${user.name || email},
      ${isSuperAdmin ? "admin" : "customer"},
      'approved'
    )
    on conflict (user_id) do update set
      email = excluded.email,
      full_name = excluded.full_name,
      role = case
        when excluded.role = 'admin' then 'admin'
        when profiles.role = 'owner' then 'owner'
        else 'customer'
      end,
      approval_status = case
        when excluded.role = 'admin' then 'approved'
        when profiles.role = 'owner' then profiles.approval_status
        else 'approved'
      end
  `;

  return NextResponse.json({ ok: true, role: isSuperAdmin ? "admin" : "customer" });
}
