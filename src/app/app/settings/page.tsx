import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SettingsPage } from "@/components/SettingsPage";

async function SettingsContent() {
  await io();
  const session = await auth();
  if (!session?.user) redirect("/");
  return <SettingsPage />;
}

export default function SettingsRoute() {
  return (
    <Suspense
      fallback={
        <main style={{ padding: "2rem", textAlign: "center", color: "var(--text-2)" }}>
          Loading…
        </main>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
