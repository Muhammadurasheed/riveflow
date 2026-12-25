"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui";

export function StartFundCta({
  children,
  variant = "dark",
  className = "",
  target = "/app/new",
}: {
  children: React.ReactNode;
  variant?: "primary" | "dark" | "quiet" | "outline" | "light" | "danger";
  className?: string;
  target?: string;
}) {
  const { user } = useAuth();
  const href = user ? target : `/auth?returnTo=${encodeURIComponent(target)}`;
  return (
    <Button href={href} variant={variant} className={className}>
      {children}
    </Button>
  );
}

export function StartFundLink({
  children,
  className = "plain-link",
  target = "/app/new",
}: {
  children: React.ReactNode;
  className?: string;
  target?: string;
}) {
  const { user } = useAuth();
  const href = user ? target : `/auth?returnTo=${encodeURIComponent(target)}`;
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}
