"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookHeart, BriefcaseBusiness, GraduationCap, HeartPulse, House, PartyPopper, UsersRound } from "lucide-react";
import { AppShell, Button, Notice } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

const categories = [
  { id: "FAMILY", label: "Family support", icon: <House size={17} /> },
  { id: "MEDICAL", label: "Medical care", icon: <HeartPulse size={17} /> },
  { id: "SCHOOL", label: "School costs", icon: <GraduationCap size={17} /> },
  { id: "EVENT", label: "An event or trip", icon: <PartyPopper size={17} /> },
  { id: "COMMUNITY", label: "Community", icon: <UsersRound size={17} /> },
  { id: "RENT_BILLS", label: "Shared bills", icon: <BriefcaseBusiness size={17} /> },
  { id: "OTHER", label: "Something else", icon: <BookHeart size={17} /> },
];

export default function WelcomePage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [selected, setSelected] = useState("");

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
  }, [ready, user, router]);

  function continueToCreate() {
    if (selected) localStorage.setItem("riveflow-category", selected);
    router.push("/app/new");
  }

  if (!ready || !user) return null;
  return (
    <AppShell>
      <div className="auth-wrap" style={{ maxWidth: 850 }}>
        <section className="card auth-card">
          <h1>What are you collecting for?</h1>
          <p>Pick a category to help people understand your group fund. You can skip this for now.</p>
          <div className="choice-options">
            {categories.map((category) => <button key={category.id} type="button" className={`choice-option ${selected === category.id ? "selected" : ""}`} onClick={() => setSelected(category.id)}>{category.icon}{category.label}</button>)}
          </div>
          <div className="form-actions"><Button variant="quiet" onClick={() => router.push("/app")}>Skip for now</Button><Button onClick={continueToCreate}>Continue</Button></div>
        </section>
        <aside className="auth-aside" style={{ minHeight: 340 }}>
          <div><blockquote>Take a moment to make the purpose clear. It helps people feel good about giving.</blockquote><p>You can review everything before the fund is shared.</p></div>
          <Notice>Choose what feels right. This can be changed when you create your fund.</Notice>
        </aside>
      </div>
    </AppShell>
  );
}
