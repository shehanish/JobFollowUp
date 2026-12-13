import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="legal-page">
      <Link href="/" className="link-btn">
        ← Followup
      </Link>
      <h1>Terms of Service</h1>
      <p>Last updated: 11 December 2026</p>

      <h2>The service</h2>
      <p>
        Followup helps you track job applications, optionally importing related messages from Gmail
        for date ranges you select. The product is provided free during launch, as-is, without
        warranties of any kind.
      </p>

      <h2>Your account</h2>
      <p>
        You must use a Google account you control. You are responsible for activity under your
        account. You may delete your account in Settings at any time.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Use Followup only for your own job search.</li>
        <li>Do not attempt to access another user&apos;s data.</li>
        <li>Do not abuse Gmail sync (for example automated bulk scraping beyond personal use).</li>
      </ul>

      <h2>Gmail</h2>
      <p>
        Gmail access is optional and read-only. Google&apos;s terms also apply to your use of Google
        sign-in and Gmail. We are not affiliated with Google.
      </p>

      <h2>Data accuracy</h2>
      <p>
        Automatic email classification can miss or mis-label messages. Always verify statuses that
        matter to you. Followup is not career advice or an employment guarantee.
      </p>

      <h2>Availability</h2>
      <p>
        We may change or discontinue features. We are not liable for lost applications, missed
        follow-ups, or downtime.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms can be sent to{" "}
        <a href="mailto:shehani1207@gmail.com">shehani1207@gmail.com</a>.
      </p>

      <p>
        <Link href="/privacy">Privacy Policy</Link>
      </p>
    </div>
  );
}
