import { PRICES_INR } from "@pp/shared";

/** Landing page. The caregiver dashboard (Supabase Auth, RLS-scoped reads) is milestone M3. */
export default function Home() {
  return (
    <main>
      <h1>Patti Pehchaan</h1>
      <p>Photograph a medicine strip on WhatsApp. Patti Pehchaan reads the name, batch and expiry, reminds the family at the times you set, and warns before a strip expires.</p>
      <ul>
        <li>English, हिन्दी and বাংলা</li>
        <li>Reminders repeat only what you entered. Patti Pehchaan never decides a dose.</li>
        <li>Not sure what a loose tablet is? It checks only against your own photographed strips, and says &ldquo;ask your chemist&rdquo; when it isn&rsquo;t sure.</li>
      </ul>
      <p>
        Free for 1 person and 3 medicines. Family plan ₹{PRICES_INR.family_monthly}/month or ₹{PRICES_INR.family_yearly.toLocaleString("en-IN")}/year.
      </p>
    </main>
  );
}
