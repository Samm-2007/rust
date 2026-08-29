import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "بررسی رادیوگرافی جوش",
  description: "سامانه بررسی رادیوگرافی جوشکاری لوله با کمک هوش مصنوعی",
  icons: {
    icon: "/site-icon.png",
    shortcut: "/site-icon.png",
    apple: "/site-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
