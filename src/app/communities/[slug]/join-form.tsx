"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./community.module.css";

export default function JoinForm({
  slug,
  isRegistrationOpen,
  isLoggedIn,
  membershipStatus,
}: {
  slug: string;
  isRegistrationOpen: boolean;
  isLoggedIn: boolean;
  membershipStatus: string | null;
}) {
  const router = useRouter();
  const [playerId, setPlayerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError(false);
    try {
      const response = await fetch(`/api/communities/${encodeURIComponent(slug)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegistrationOpen ? { playerId } : {}),
      });
      const result = await response.json() as { status?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "تعذر إرسال الطلب.");
      if (result.status === "WAITLISTED") {
        setMessage("تم تسجيل طلبك في قائمة الانتظار. لا تحتاج إلى إدخال معرّف لاعب الآن.");
      } else if (result.status === "JOINED") {
        setMessage("تم انضمامك إلى المجتمع. ملف اللاعب جاهز وغير موثّق بعد.");
      } else {
        setMessage("أنت عضو بالفعل في هذا المجتمع.");
      }
      router.refresh();
    } catch (caught) {
      setError(true);
      setMessage(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  if (!isLoggedIn) {
    return <div className={styles.joinPanel}>
      <p>سجّل الدخول إلى MT ARENA أولاً، ثم يمكنك طلب الانضمام إلى هذا العالم.</p>
      <Link className={styles.joinButton} href="/login">تسجيل الدخول للانضمام</Link>
    </div>;
  }

  if (membershipStatus === "ACTIVE") {
    return <div className={styles.joinPanel}>
      <strong className={styles.memberStatus}>أنت عضو في هذا المجتمع</strong>
      <p>يمكنك فتح ملف لاعب المجتمع من هذا المكان.</p>
      <Link className={styles.joinButton} href={`/communities/${slug}/player`}>عرض ملف اللاعب</Link>
    </div>;
  }

  if (membershipStatus === "PENDING") {
    return <div className={styles.joinPanel}>
      <strong className={styles.pendingStatus}>طلبك في قائمة الانتظار</strong>
      <p>سنتيح لك إكمال الانضمام عندما يفتح التسجيل.</p>
    </div>;
  }

  return <form className={styles.joinPanel} onSubmit={submit}>
    <h2>{isRegistrationOpen ? "انضم إلى هذا المجتمع" : "قائمة انتظار المجتمع"}</h2>
    {isRegistrationOpen ? (
      <>
        <label htmlFor="community-player-id">معرّف اللاعب داخل اللعبة</label>
        <input id="community-player-id" value={playerId} onChange={(event) => setPlayerId(event.target.value.replace(/\D/g, "").slice(0, 20))} inputMode="numeric" pattern="[0-9]{5,20}" minLength={5} maxLength={20} required />
        <p>يُستخدم هذا المعرّف لربط ملف اللاعب بهذا المجتمع. يبدأ الملف بحالة غير موثّق.</p>
      </>
    ) : (
      <p>التسجيل مغلق مؤقتاً. أرسل طلب انتظار دون إدخال معرّف اللاعب؛ يمكنك إضافته عند فتح التسجيل.</p>
    )}
    <button className={styles.joinButton} type="submit" disabled={busy || (isRegistrationOpen && !/^\d{5,20}$/.test(playerId))}>
      {busy ? "جارٍ الإرسال..." : isRegistrationOpen ? "تأكيد الانضمام" : "طلب الانضمام إلى قائمة الانتظار"}
    </button>
    {message && <p className={error ? styles.joinError : styles.joinSuccess} role="status">{message}</p>}
  </form>;
}
