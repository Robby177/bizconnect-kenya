import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

export async function GET() {
  const { data } = await auth.getSession();
  if (!data?.user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const products = await sql`
    select
      p.id,
      p.name,
      p.description,
      p.price_kes,
      p.size,
      p.image_url,
      b.name as business_name,
      b.whatsapp_phone
    from products p
    join businesses b on b.id = p.business_id
    join profiles pr on pr.user_id = b.owner_user_id
    where p.is_available = true
      and pr.role = 'owner'
      and pr.approval_status = 'approved'
    order by p.created_at desc
    limit 100
  `;

  return NextResponse.json({ products });
}
