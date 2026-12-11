import { parseJobMail } from "../src/lib/gmail-parser";

type Sample = [expected: string, from: string, subject: string, body: string];

const samples: Sample[] = [
  // ---- applied (EN)
  ["APPLIED", "Acme Careers <careers@acme.com>", "Thank you for applying to Acme", "Hi Shehani, thanks for applying for the Data Analyst role. Our team will review your application and get back to you."],
  ["APPLIED", "jobs@nova.io", "Application received – Backend Engineer", "We have received your application for Backend Engineer. We will carefully review your profile."],
  ["APPLIED", "Bright Hiring Team <no-reply@ashbyhq.com>", "Your application to Bright", "Your application has been submitted successfully. We appreciate your interest in Bright."],
  ["APPLIED", "Orbit Talent <talent@orbit.com>", "Confirmation of your application", "This is a confirmation that we received your application for the QA Engineer position. Your application is now under review."],
  ["APPLIED", "LinkedIn <jobs-noreply@linkedin.com>", "Shehani, your application was sent to Zalando", "Your application was sent to Zalando\nSoftware Tester\nZalando\nBerlin"],
  // ---- applied (DE)
  ["APPLIED", "Karriere Muster GmbH <karriere@muster.de>", "Ihre Bewerbung bei der Muster GmbH", "Sehr geehrte Frau Karunathilake, vielen Dank für Ihre Bewerbung als Projektmanagerin (m/w/d). Wir werden Ihre Unterlagen sorgfältig prüfen und melden uns zeitnah."],
  ["APPLIED", "noreply@personio.de", "Eingangsbestätigung Ihrer Bewerbung", "Hallo Shehani, wir bestätigen den Eingang deiner Bewerbung. Dein Team von Beispiel AG"],
  ["APPLIED", "HR <hr@firma.de>", "Bewerbung erfolgreich übermittelt", "Liebe Shehani, deine Bewerbung wurde erfolgreich übermittelt. Wir sehen uns deine Unterlagen in Ruhe an."],
  ["APPLIED", "Recruiting <recruiting@techwerk.de>", "Deine Bewerbung", "Hallo Shehani, schön, dass du dich bei uns als Werkstudent Data Science beworben hast. Deine Bewerbung liegt uns nun vor."],
  // ---- rejected (EN)
  ["REJECTED", "Acme Careers <careers@acme.com>", "Your application to Acme", "Thank you for your interest. Unfortunately, we have decided to move forward with other candidates whose experience more closely matches our needs."],
  ["REJECTED", "jobs@nova.io", "Update on your application", "After careful consideration, we will not be moving forward with your application at this time."],
  ["REJECTED", "Orbit <talent@orbit.com>", "Backend Engineer at Orbit", "We regret to inform you that the position has been filled."],
  ["REJECTED", "People Team <people@zeta.com>", "Your application", "We have decided to pursue other candidates for this role. We wish you the best in your search."],
  // ---- rejected (DE)
  ["REJECTED", "Karriere Muster GmbH <karriere@muster.de>", "Ihre Bewerbung", "Leider müssen wir Ihnen mitteilen, dass wir uns für einen anderen Kandidaten entschieden haben."],
  ["REJECTED", "HR <hr@firma.de>", "Rückmeldung zu deiner Bewerbung", "Wir bedauern, dir mitteilen zu müssen, dass die Stelle bereits anderweitig besetzt wurde."],
  ["REJECTED", "Recruiting <recruiting@techwerk.de>", "Deine Bewerbung als Data Analyst", "Nach sorgfältiger Prüfung haben wir uns entschieden, anderen Bewerber*innen den Vorzug zu geben."],
  ["REJECTED", "jobs@beispiel.de", "Absage", "Hallo Shehani, vielen Dank für deine Bewerbung. Leider können wir dir keine positive Rückmeldung geben."],
  ["REJECTED", "Talent Team <talent@flux.de>", "Your application", "Thanks again for your time. We have decided not to progress your application further."],
  ["APPLIED", "Bewerbermanagement <bewerbung@stadtwerke.de>", "Ihre Bewerbung um die Stelle Sachbearbeiter (m/w/d)", "Sehr geehrte Frau Karunathilake, hiermit bestätigen wir den Eingang Ihrer Bewerbungsunterlagen. Ihre Bewerbung wird derzeit geprüft."],
  ["INTERVIEW", "Lea from Flux <lea@flux.de>", "Interview scheduled: Flux x Shehani", "Your interview with Flux is confirmed for Monday 10:00. Join via Google Meet: meet.google.com/abc-defg-hij"],
  ["null", "Flux <events@flux.de>", "Absage: Meetup am Donnerstag", "Leider müssen wir das Meetup am Donnerstag absagen."],
  // ---- interview (EN)
  ["INTERVIEW", "Acme Careers <careers@acme.com>", "Interview invitation – Data Analyst", "We'd like to invite you to an interview. Please book a slot that works for you using the link below."],
  ["INTERVIEW", "Nova Recruiting <recruiting@nova.io>", "Next steps", "We are happy to move you forward to the next stage of our process."],
  ["INTERVIEW", "Orbit <talent@orbit.com>", "Coding challenge", "As a next step, please complete the coding challenge within 5 days."],
  // ---- interview (DE)
  ["INTERVIEW", "Karriere Muster GmbH <karriere@muster.de>", "Einladung zum Vorstellungsgespräch", "Wir möchten Sie gerne zu einem Vorstellungsgespräch einladen. Bitte teilen Sie uns mit, welcher Termin Ihnen passt."],
  ["INTERVIEW", "Recruiting <recruiting@techwerk.de>", "Kennenlerngespräch", "Wir würden dich gerne näher kennenlernen und ein Kennenlerngespräch per Teams vereinbaren."],
  // ---- offer
  ["OFFER", "Acme Careers <careers@acme.com>", "Your offer from Acme", "Congratulations! We are delighted to offer you the position of Data Analyst. Please find the offer letter attached."],
  ["OFFER", "HR <hr@firma.de>", "Vertragsangebot", "Wir freuen uns, Ihnen die Stelle als Projektmanagerin anbieten zu können. Anbei finden Sie den Arbeitsvertrag."],
  // ---- not job status
  ["null", "Acme Careers <careers@acme.com>", "Verify your email", "Enter the following code to complete the verification process: 123456"],
  ["null", "LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>", "30+ new jobs for you", "New jobs matching Software Tester in Berlin"],
  ["null", "Interview Cake <yourfriends@interviewcake.com>", "Weekly interview question", "Time for this week's practice coding interview question!"],
  ["null", "Recruiting <recruiting@techwerk.de>", "Deine Bewerbung", "Wenn deine Unterlagen überzeugen, laden wir dich zu einem Gespräch ein."],
  ["null", "service@paypal.de", "Thank you for applying", "Your Ratenzahlung application has been received."],
];

let ok = 0;
for (const [expected, from, subject, body] of samples) {
  const parsed = parseJobMail({ from, subject, body }, ["Shehani", "Karunathilake"]);
  const got = parsed?.kind ?? "null";
  const pass = got === expected;
  if (pass) ok += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${expected.padEnd(9)} got ${got.padEnd(9)} ${parsed ? `[${parsed.company} / ${parsed.jobTitle}]` : ""} ${subject}`);
}
console.log(`\n${ok}/${samples.length} passed`);
