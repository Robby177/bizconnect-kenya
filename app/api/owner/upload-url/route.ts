import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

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

  let body: { contentType?: string; size?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  }

  const contentType = String(body.contentType ?? "");
  const extension = allowedTypes[contentType];
  const size = Number(body.size);
  if (!extension) {
    return NextResponse.json({ error: "Choose a JPG, PNG or WebP image." }, { status: 400 });
  }
  if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be smaller than 5 MB." }, { status: 400 });
  }

  const bucket = process.env.BIZCONNECT_IMAGE_BUCKET;
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (!bucket || !endpoint || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    return NextResponse.json({ error: "Image storage is not configured. Please contact support." }, { status: 503 });
  }

  const key = `products/${user.id}/${randomUUID()}.${extension}`;
  const client = new S3Client({ forcePathStyle: true });
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
  const imageUrl = `${endpoint.replace(/\/$/, "")}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

  return NextResponse.json({ uploadUrl, imageUrl, key, contentType });
}
