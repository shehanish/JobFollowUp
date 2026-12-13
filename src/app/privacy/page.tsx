import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="legal-page">
      <Link href="/" className="link-btn">
        ← Followup
      </Link>
      <h1>Privacy Policy</h1>
      <p>Last updated: 11 December 2026</p>

      <h2>Who we are</h2>
      <p>
        Followup (&quot;we&quot;) is a job-application tracking product. This policy explains what we collect
        when you use the service at our website.
      </p>

      <h2>Account information</h2>
      <p>
        When you sign in with Google we receive your name, email address and profile image. We store
        these to identify your account and show them in the product.
      </p>

      <h2>Gmail access</h2>
      <ul>
        <li>
          With your consent we request <strong>read-only</strong> Gmail access (
          <code>gmail.readonly</code>).
        </li>
        <li>
          Sync only runs when you choose a date range and press Sync. We do not scan your whole inbox
          in the background.
        </li>
        <li>
          We read message metadata and bodies only to detect job-application emails (confirmations,
          rejections, interviews, offers). We store derived fields (company, title, status, dates) and
          short subject/sender records for your timeline.
        </li>
        <li>We do not send email on your behalf. We do not sell inbox contents.</li>
        <li>You can disconnect Google or delete your account at any time in Settings.</li>
      </ul>
      <p>
        Followup&apos;s use and transfer of information received from Google APIs to any other app
        adheres to the{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>

      <h2>Application data you enter</h2>
      <p>
        Jobs you add manually, notes, salary, locations and commute estimates are stored in our
        database and are private to your account.
      </p>

      <h2>Home address</h2>
      <p>
        If you save a home address we use it only to estimate commute times via public mapping APIs
        (OpenStreetMap Nominatim and OSRM).
      </p>

      <h2>Cookies and sessions</h2>
      <p>
        We use a session cookie so you stay signed in. We do not use advertising trackers.
      </p>

      <h2>Deletion</h2>
      <p>
        Deleting your account removes your user record, applications, Gmail events and linked OAuth
        tokens from our database.
      </p>

      <h2>Contact</h2>
      <p>
        For privacy questions or data requests, email us at{" "}
        <a href="mailto:shehani1207@gmail.com">shehani1207@gmail.com</a>.
      </p>

      <p>
        <Link href="/terms">Terms of Service</Link>
      </p>
    </div>
  );
}
