import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SignInButton } from "@/components/SignInButton";
import { AccessRequestForm } from "@/components/AccessRequestForm";

function LandingShell() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="brand">
          <div className="brand-mark" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                stroke="white"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          Followup
        </div>
        <div className="landing-nav-actions">
          <Link href="/privacy" className="link-btn">
            Privacy
          </Link>
          <SignInButton label="Sign in" className="btn btn-secondary" />
        </div>
      </header>

      <main className="landing-hero">
        <h1>Track your job applications.</h1>
        <div className="landing-cta">
          <SignInButton label="Continue with Google" className="btn btn-primary" />
        </div>

        <AccessRequestForm />
      </main>

      <footer className="landing-footer">
        <span>Followup</span>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </footer>
    </div>
  );
}

async function LandingGate() {
  await io();
  const session = await auth();
  if (session?.user) redirect("/app");
  return <LandingShell />;
}

export default function LandingPage() {
  return (
    <Suspense fallback={<LandingShell />}>
      <LandingGate />
    </Suspense>
  );
}
