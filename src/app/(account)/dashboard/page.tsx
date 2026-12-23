import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import LogoutButton from "@/components/logout-button";
import { MtIdShell } from "@/components/mt-id-shell";
import styles from "../register/account.module.css";
import { COMMUNITY_ORDER } from "@/lib/communities/registry";
import PresenceVisibilityControl from "@/components/presence-visibility-control";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [memberships, communities] = await Promise.all([
    prisma.communityMember.findMany({
      where: { userId: user.id },
      select: {
        status: true,
        community: {
          select: { slug: true, name: true, isEnabled: true, game: { select: { isEnabled: true } } },
        },
      },
    }),
    prisma.community.findMany({
      where: { slug: { in: [...COMMUNITY_ORDER] } },
      select: { id: true, slug: true, name: true, isEnabled: true, game: { select: { isEnabled: true } } },
    }),
  ]);
  const profileRows = await prisma.playerGameProfile.findMany({
    where: { userId: user.id },
    select: { communityId: true },
  });
  const profileIds = new Set(profileRows.map((item) => item.communityId));
  const membershipBySlug = new Map(memberships.map((item) => [item.community.slug, item.status]));

  const profileItems = [
    ["البريد الإلكتروني", user.email],
    ["رقم الهاتف", user.phone],
    ["الدولة", user.countryCode],
    ["حالة الحساب", "نشط ومفعّل"],
  ];

  return (
    <MtIdShell eyebrow="YOUR PLAYER IDENTITY" title="حسابي في MT ARENA" description="ملفك الشخصي المرتبط بجلسة دخول آمنة." memberNavigation>
      <div className={styles.profileHead}>
        <div className={styles.avatar} aria-hidden="true">{user.displayName.trim().charAt(0).toUpperCase()}</div>
        <div><strong>{user.displayName}</strong><span>عضو MT ARENA · حساب مفعّل</span></div>
      </div>
      <div className={styles.profileGrid}>
        {profileItems.map(([label, value]) => <div className={styles.profileItem} key={label}>
          <span>{label}</span><strong dir={label === "رقم الهاتف" ? "ltr" : undefined} style={label === "رقم الهاتف" ? { textAlign: "left", unicodeBidi: "isolate", direction: "ltr" } : undefined}>{value || "—"}</strong>
        </div>)}
      </div>
      <PresenceVisibilityControl initialHidden={user.hidePresence} />
      <section className={styles.communityAccounts}>
        <h2>عوالم الألعاب والعضويات</h2>
        <p>إنشاء حساب MT ARENA لا يضيفك تلقائياً إلى أي مجتمع.</p>
        <div className={styles.communityAccountList}>
          {communities.map((community) => {
            const status = membershipBySlug.get(community.slug) ?? null;
            const active = community.isEnabled && community.game.isEnabled;
            return <article className={styles.communityAccount} key={community.id}>
              <div><strong>{community.name}</strong><span>{status === "ACTIVE" ? "عضو نشط" : status === "PENDING" ? "قائمة انتظار" : active ? "لم تنضم بعد" : "المجتمع غير متاح"}</span></div>
              <Link href={status === "ACTIVE" && profileIds.has(community.id) ? `/communities/${community.slug}/player` : `/communities/${community.slug}`}>
                {status === "ACTIVE" && profileIds.has(community.id) ? "ملف اللاعب" : "فتح المجتمع"} ↗
              </Link>
            </article>;
          })}
        </div>
      </section>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 22 }}>
        <Link className={styles.link} href="/">العودة إلى الردهة</Link><LogoutButton />
      </div>
    </MtIdShell>
  );
}
