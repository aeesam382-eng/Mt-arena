import { getCurrentUser } from "@/lib/auth-session";
import ArenaHome from "@/components/arena-home";
export const dynamic = "force-dynamic";
export default async function HomePage(){const user=await getCurrentUser();return <ArenaHome displayName={user?.displayName??null}/>;}
