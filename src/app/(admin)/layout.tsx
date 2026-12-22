import type { ReactNode } from "react";
import { requireAdminPageAccess } from "@/lib/admin-authorization";

export const dynamic = "force-dynamic";

export default async function AdminRouteLayout({ children }: { children: ReactNode }) {
  await requireAdminPageAccess("admin.access");
  return children;
}
