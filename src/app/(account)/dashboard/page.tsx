import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import LogoutButton from "@/components/logout-button";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const profileItems = [
    ["البريد الإلكتروني", user.email],
    ["رقم الهاتف", user.phone],
    ["الدولة", user.countryCode],
    ["حالة الحساب", "نشط ومفعّل"],
  ];

  return (
    <MtIdShell
      eyebrow="YOUR PLAYER IDENTITY"
      title="حسابي في MT ARENA"
      description="ملفك الشخصي المرتبط بجلسة دخول آمنة."
    >
      <div className={styles.profileHead}>
        <div className={styles.avatar} aria-hidden="true">{user.displayName.trim().charAt(0).toUpperCase()}</div>
        <div><strong>{user.displayName}</strong><span>عضو MT ARENA · حساب مفعّل</span></div>
      </div>
      <div className={styles.profileGrid}>
        {profileItems.map(([label, value]) => (
          <div className={styles.profileItem} key={label}>
            <span>{label}</span><strong dir={label === "رقم الهاتف" ? "ltr" : undefined} style={label === "رقم الهاتف" ? { textAlign: "left", unicodeBidi: "isolate", direction: "ltr" } : undefined}>{value || "—"}</strong>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 22 }}>
        <LogoutButton />
      </div>
    </MtIdShell>
  );
}
