"use client";
import { useEffect } from "react";
export default function PresenceHeartbeat() {
  useEffect(() => {
    let active = true;
    const send = () => {
      if (active && document.visibilityState === "visible")
        void fetch("/api/presence/heartbeat", { method: "POST", cache: "no-store", credentials: "same-origin" }).catch(() => undefined);
    };
    send();
    const timer = window.setInterval(send, 60_000);
    const visibility = () => { if (document.visibilityState === "visible") send(); };
    document.addEventListener("visibilitychange", visibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  return null;
}