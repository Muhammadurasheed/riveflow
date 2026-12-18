"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { Notice } from "@/components/ui";

export function ConnectivityNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return <div className="connectivity-banner"><Notice tone="error"><WifiOff size={15} /> You are offline. We will refresh balances and records when you reconnect.</Notice></div>;
}
