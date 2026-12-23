import Link from "next/link";
import styles from "./member-navigation.module.css";

export default function MemberNavigation() {
  return (
    <nav className={styles.navigation} aria-label="تنقل حساب العضو">
      <Link href="/">الرئيسية</Link>
      <Link href="/dashboard" aria-current="page">ملفي الشخصي</Link>
      <Link href="/#worlds">عوالم الألعاب</Link>
      <Link href="/#portals">أقسام المنصة</Link>
    </nav>
  );
}
