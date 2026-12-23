import { auth } from "@/lib/auth/server";

// Protect the three application areas. Auth endpoints and the sign-in page
// remain public so users are never trapped in a redirect loop.
export default auth.middleware({ loginUrl: "/auth/sign-in" });

export const config = {
  matcher: ["/shop/:path*", "/owner/:path*", "/admin/:path*"],
};
