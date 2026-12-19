import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MT ARENA | PLAY • COMPETE • EARN",
  description: "MT ARENA — Global Gaming Community & Creator Economy.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
