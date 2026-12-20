"use client";

import { useState } from "react";

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const result = await response.json();
      if (!response.ok || result.status !== "SIGNED_OUT") throw new Error(result.error || "تعذر تسجيل الخروج.");
      window.location.assign("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تسجيل الخروج.");
      setBusy(false);
    }
  }

  return (
    <span className="logout-wrap">
      <button className="logout-button" type="button" onClick={logout} disabled={busy}>
        {busy ? "جارٍ تسجيل الخروج..." : "تسجيل الخروج"}
      </button>
      {error && <span className="logout-error" role="alert">{error}</span>}
    </span>
  );
}
