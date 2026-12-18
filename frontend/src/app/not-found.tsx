import { Button } from "@/components/ui";

export default function NotFound() {
  return <main className="error-screen"><div className="empty-mark">404</div><h1>This page is not here.</h1><p>The link may have changed, or the page may have been removed.</p><Button href="/">Back to riveflow</Button></main>;
}
