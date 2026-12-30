import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AdminPayoutsPanel from "@/components/admin-payouts-panel";
import { requireCurrentPlatformOwner } from "@/lib/rewards/payout-authorization";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MT ARENA | إدارة الصرف · Payout Administration",
  description:
    "واجهة محمية لإدارة عمليات الصرف. Restricted platform payout administration.",
};

export default async function AdminPayoutsPage() {
  try {
    await requireCurrentPlatformOwner();
  } catch {
    notFound();
  }

  return <AdminPayoutsPanel />;
}
