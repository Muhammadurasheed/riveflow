import Link from "next/link";
import Image from "next/image";
import {
  Building2,
  Check,
  CircleCheck,
  CircleHelp,
  Clock3,
  GraduationCap,
  HeartHandshake,
  Home,
  LockKeyhole,
  Plane,
  ReceiptText,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { ContributionMeshMap } from "@/components/contribution-mesh-map";
import { CrossBorderPreview } from "@/components/cross-border-preview";
import { StartFundCta, StartFundLink } from "@/components/start-fund-cta";
import { Button, Footer, SiteHeader } from "@/components/ui";

const questions = [
  ["Who is Riveflow for?", "Any group pooling money together: friends, families, classmates, teams, or community groups."],
  ["Do contributors need an account?", "No. Contributors can open your fund link and pay as guests without signing up."],
  ["How does privacy work?", "Contributors choose how their name or amount appears, and organisers can set what is shown on the public fund."],
  ["Can I record cash contributions too?", "Yes. Organisers can log cash payments directly in the fund record with a name and a note."],
];

const useCases = [
  {
    icon: Building2,
    title: "Estate & service levies",
    copy: "Collect monthly security, waste, and facility dues from residents with clear paid and unpaid records.",
  },
  {
    icon: HeartHandshake,
    title: "Family & care support",
    copy: "Pool medical bills, family milestones, or emergency support with contributor privacy controls.",
  },
  {
    icon: GraduationCap,
    title: "School & PTA dues",
    copy: "Organise class levies, graduation contributions, and excursion funds without chasing bank screenshots.",
  },
  {
    icon: Plane,
    title: "Events, trips & aso-ebi",
    copy: "Manage group getaways, weddings, and celebrations with fixed shares or open contributions.",
  },
  {
    icon: Home,
    title: "Rent & shared bills",
    copy: "Split flatmate utilities, internet, or shared office expenses so everyone sees what is settled.",
  },
  {
    icon: UsersRound,
    title: "Community & alumni pools",
    copy: "Run club dues, religious group projects, and alumni contributions in one shared ledger.",
  },
];

const steps = [
  { number: "01", icon: UsersRound, title: "Set the fund", copy: "Name the collection, add a target or set individual shares, and choose your payout destination." },
  { number: "02", icon: CircleCheck, title: "Share the link", copy: "Send one link to the group so contributors can review the details, pay as guests, and get a receipt." },
  { number: "03", icon: ReceiptText, title: "Track and pay out", copy: "Organisers and contributors follow incoming payments in real time, and funds withdraw to the right account." },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero hero-seamless">
          <div className="hero-map-backdrop" aria-hidden="true">
            <ContributionMeshMap />
          </div>
          <div className="hero-inner hero-inner-overlay">
            <div className="hero-copy">
              <h1>Group collections, made easy.</h1>
              <p>A simpler way to pool money with people, whether they&apos;re next door or abroad.</p>
              <div className="hero-actions">
                <StartFundCta variant="dark">Start a fund</StartFundCta>
                <Button href="#how-it-works" variant="outline">See how it works</Button>
              </div>
              <div className="hero-footnote"><ShieldCheck size={16} /> Instant records, verified payouts, and receipts everyone can check.</div>
            </div>
          </div>
        </section>

        <section className="section story-section" id="how-it-works">
          <div className="section-inner story-layout">
            <div className="section-heading story-heading">
              <h2>One fund link instead of someone&apos;s personal account and screenshot chases.</h2>
              <p>Create a fund and share one link. Contributors send their quotas straight to Riveflow and see their payment recorded right away. When the fund is complete, or whenever you&apos;re ready, withdraw to your account or directly to the right recipient.</p>
              <StartFundLink className="plain-link">Start a fund</StartFundLink>
            </div>
            <figure className="story-photo">
              <Image src="/media/group-collection.jpg" alt="Friends sitting together outdoors" fill sizes="(max-width: 760px) 100vw, 52vw" />
            </figure>
          </div>
        </section>

        <section className="section choice-section">
          <div className="section-inner">
            <div className="section-heading">
              <h2>Two ways to collect.</h2>
              <p>Choose an open pool for flexible giving, or set specific shares for everyone.</p>
            </div>
            <div className="choice-grid">
              <article className="choice-card">
                <span className="choice-mark choice-mark-orange"><UsersRound size={20} /></span>
                <h3>Open group pools</h3>
                <p>Set a target or keep it open, so people can contribute what works for them.</p>
                <StartFundCta variant="outline" target="/app/new?type=POOL">Start a group pool</StartFundCta>
                <div className="choice-stamp" aria-hidden="true"><span>open goal</span><span>one record</span></div>
              </article>
              <article className="choice-card choice-card-lilac">
                <span className="choice-mark choice-mark-lilac"><CircleCheck size={20} /></span>
                <h3>Specific shares</h3>
                <p>Divide a known cost. Set amounts per person for dues, shared bills, or group costs, so everyone sees clearly who has paid and who still owes.</p>
                <StartFundCta variant="outline" target="/app/new?type=SPLIT">Set specific shares</StartFundCta>
                <div className="choice-stamp split-stamp" aria-hidden="true"><span>set shares</span><span>clear status</span></div>
              </article>
            </div>
          </div>
        </section>

        <section className="section cross-border-section" id="cross-border">
          <div className="section-inner cross-border-layout">
            <div className="cross-border-copy">
              <h2>Built for contributors near and far.</h2>
              <p>Support contributors across locations as live multi-currency capabilities roll out. People can contribute from where they are while the fund stays organized in one place, with applicable amounts and charges shown before checkout.</p>
              <div className="cross-border-points">
                <span><Check size={15} /> Contribute from local or remote locations</span>
                <span><Check size={15} /> Review applicable amounts and charges before paying</span>
                <span><Check size={15} /> Keep every payment in one shared record</span>
              </div>
            </div>
            <CrossBorderPreview />
          </div>
        </section>

        <section className="section usecases-section" id="collections">
          <div className="section-inner">
            <div className="section-heading">
              <h2>Built for every kind of group collection.</h2>
              <p>From monthly estate levies to family support and shared trips, keep every contribution in one clear record.</p>
            </div>
            <div className="usecases-grid">
              {useCases.map(({ icon: Icon, title, copy }) => (
                <article className="usecase-card" key={title}>
                  <span className="usecase-icon"><Icon size={19} /></span>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section steps-section">
          <div className="section-inner">
            <div className="section-heading">
              <h2>Fast, straightforward setup.</h2>
            </div>
            <div className="step-grid">
              {steps.map(({ number, icon: Icon, title, copy }) => (
                <article className="step-card" key={number}>
                  <div className="step-top"><span className="step-num">{number}</span><Icon size={20} /></div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section trust-section">
          <div className="section-inner trust-layout">
            <div className="trust-copy-block">
              <h2>Instant visibility, on your terms.</h2>
              <p className="trust-copy">No need to pass bank receipts around: contributions show up right away and can be verified. Contributors also keep control over privacy, choosing how their details appear to the organiser or the public.</p>
              <div className="trust-note"><Clock3 size={17} /><span><strong>Verified receipts</strong><small>Every contribution gets a checkable record tied to the fund.</small></span></div>
              <div className="trust-link"><Button href="/fees" variant="outline">See fee details</Button></div>
            </div>
            <div className="receipt-large">
              <div className="receipt-large-top"><span className="receipt-large-brand">riveflow</span><small>PAYMENT RECORD</small></div>
              <div className="receipt-large-amount">Receipt, kept with the fund</div>
              <div className="receipt-meta"><span>Visibility</span><small>Updates as soon as payment clears</small></div>
              <div className="receipt-meta"><span>Verification</span><small>Checkable receipt code</small></div>
              <div className="receipt-meta"><span>Privacy</span><small>Controlled by each contributor</small></div>
              <div className="receipt-verified"><LockKeyhole size={15} /> Receipt details can be checked</div>
            </div>
          </div>
        </section>

        <section className="section fees-section" id="fees">
          <div className="section-inner">
            <div className="section-heading">
              <h2>Clearer charges before you commit.</h2>
              <p>Outside of standard bank transfer or statutory charges like VAT, contributors see every applicable fee before they pay.</p>
            </div>
            <div className="fees-card">
              <div>
                <h3>1.5% platform fee.</h3>
                <p>Each contribution carries a 1.5% fee. The organiser decides whether contributors cover it at checkout or it is deducted from the pooled fund.</p>
                <div className="fee-live">
                  <div className="fee-line"><span>Platform fee</span><strong>1.5% per contribution</strong></div>
                </div>
              </div>
              <div className="fees-breakdown">
                <div className="fee-line"><span>Who pays the fee</span><strong>Contributor or pooled fund</strong></div>
                <div className="fee-line"><span>Receipt &amp; payout verification</span><strong>Included</strong></div>
                <div className="fee-line total"><span>Check a fund&apos;s charges</span><Link className="text-link" href="/fees">Open fee calculator</Link></div>
              </div>
            </div>
          </div>
        </section>

        <section className="section faq-section" id="faq">
          <div className="section-inner faq-layout">
            <div className="section-heading faq-heading"><h2>Common questions.</h2></div>
            <div className="faq-list">{questions.map(([question, answer]) => <details key={question}><summary><span>{question}</span><CircleHelp size={18} /></summary><p>{answer}</p></details>)}</div>
          </div>
        </section>

        <section className="closing-section">
          <div className="closing-inner">
            <h2>Experience clearer, better group collections.</h2>
            <p>Start a fund in minutes, or open a shared link to contribute.</p>
            <StartFundCta variant="dark">Start a fund</StartFundCta>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
