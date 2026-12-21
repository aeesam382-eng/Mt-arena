import type { Metadata } from "next";
import "./globals.css";
import PresenceHeartbeat from "@/components/presence-heartbeat";
import { getCurrentUser } from "@/lib/auth-session";
export const metadata: Metadata = {
 title: "MT ARENA | PLAY • COMPETE • EARN",
 description: "MT ARENA — Global Gaming Community & Creator Economy.",
};
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
 const user = await getCurrentUser();
 return <html lang="en" dir="ltr"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Orbitron:wght@500;600;700;800;900&family=Rajdhani:wght@400;500;600;700&display=swap" rel="stylesheet"/></head><body>{user ? <PresenceHeartbeat /> : null}{children}</body></html>;
}
