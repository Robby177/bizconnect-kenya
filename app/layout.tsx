import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "BizConnect Kenya | Shop local. Grow together.", description: "A trusted marketplace connecting Kenyan businesses with customers." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
