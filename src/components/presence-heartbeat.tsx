"use client";

import { useEffect } from "react";

export default function PresenceHeartbeat() {
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let controller: AbortController | null = null;

    const send = async () => {
      if (!active || document.visibilityState !== "visible" || inFlight) {
        return;
      }

      inFlight = true;
      controller = new AbortController();

      try {
        const response = await fetch("/api/presence/heartbeat", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (!response.ok) {
          return;
        }
      } catch {
        // Heartbeat failures are intentionally silent.
      } finally {
        inFlight = false;
        controller = null;
      }
    };

    void send();

    const timer = window.setInterval(() => {
      void send();
    }, 60_000);

    const visibility = () => {
      if (document.visibilityState === "visible") {
        void send();
      }
    };

    document.addEventListener("visibilitychange", visibility);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);

      controller?.abort();
      controller = null;
    };
  }, []);

  return null;
}