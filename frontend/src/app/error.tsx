"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { RefreshCw } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="error-screen"><span className="empty-mark">!</span><h1>Something did not load.</h1><p>Your money and saved fund details are not affected. Try again, or return to your funds.</p><div className="action-row"><Button variant="outline" onClick={reset}><RefreshCw size={15} /> Try again</Button><Button href="/app">My funds</Button></div></main>;
}
