import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Dashboard } from "@/components/Dashboard";

function AppFallback() {
  return (
    <main style={{ padding: "2rem", textAlign: "center", color: "var(--text-2)" }}>
      Loading…
    </main>
  );
}

async function AppContent() {
  await io();
  const session = await auth();
  if (!session?.user) redirect("/");
  return <Dashboard />;
}

export default function AppPage() {
  return (
    <Suspense fallback={<AppFallback />}>
      <AppContent />
    </Suspense>
  );
}
