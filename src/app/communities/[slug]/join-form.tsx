"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./community.module.css";
import type { Language } from "@/lib/i18n";
import { uiCopy } from "@/lib/ui-copy";

export default function JoinForm({
  slug, isRegistrationOpen, isLoggedIn, membershipStatus, language,
}: {
  slug: string; isRegistrationOpen: boolean; isLoggedIn: boolean; membershipStatus: string | null; language: Language;
}) {
  const router = useRouter();
  const t = (key: Parameters<typeof uiCopy>[1]) => uiCopy(language, key);
  const [playerId, setPlayerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch(`/api/communities/${encodeURIComponent(slug)}/join`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegistrationOpen ? { playerId } : {}),
      });
      const result = await response.json() as { status?: string; error?: string };
      if (!response.ok) throw new Error(result.error || t("joinError"));
      if (result.status === "WAITLISTED") setMessage(t("joinWaitlisted"));
      else if (result.status === "JOINED") setMessage(t("joinSuccess"));
      else setMessage(t("joinExists"));
      router.refresh();
    } catch (caught) {
      setError(true); setMessage(caught instanceof Error ? caught.message : t("unexpected"));
    } finally { setBusy(false); }
  }

  if (!isLoggedIn) return <div className={styles.joinPanel}>
    <p>{t("joinLoginPrompt")}</p><Link className={styles.joinButton} href="/login">{t("joinLogin")}</Link>
  </div>;

  if (membershipStatus === "ACTIVE") return <div className={styles.joinPanel}>
    <strong className={styles.memberStatus}>{t("alreadyMember")}</strong><p>{t("openPlayerProfile")}</p>
    <Link className={styles.joinButton} href={`/communities/${slug}/player`}>{t("viewPlayerProfile")}</Link>
  </div>;

  const isPending = membershipStatus === "PENDING";
  if (isPending && !isRegistrationOpen) return <div className={styles.joinPanel}>
    <strong className={styles.pendingStatus}>{t("pendingJoin")}</strong><p>{t("pendingJoinInfo")}</p>
  </div>;

  return <form className={styles.joinPanel} onSubmit={submit}>
    <h2>{isRegistrationOpen ? t("joinWorld") : t("communityWaitlist")}</h2>
    {isRegistrationOpen ? <>
      <label htmlFor="community-player-id">{t("playerIdLabel")}</label>
      <input id="community-player-id" value={playerId} onChange={(event) => setPlayerId(event.target.value.replace(/\D/g, "").slice(0, 20))} inputMode="numeric" pattern="[0-9]{5,20}" minLength={5} maxLength={20} required />
      <p>{t("playerIdHelp")}</p>
      {isPending && <p>{t("pendingJoinInfo")}</p>}
    </> : <p>{t("closedWaitlistHelp")}</p>}
    <button className={styles.joinButton} type="submit" disabled={busy || (isRegistrationOpen && !/^\d{5,20}$/.test(playerId))}>
      {busy ? t("sending") : isRegistrationOpen ? t("confirmJoin") : t("requestWaitlist")}
    </button>
    {message && <p className={error ? styles.joinError : styles.joinSuccess} role="status">{message}</p>}
  </form>;
}