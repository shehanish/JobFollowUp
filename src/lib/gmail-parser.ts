import * as cheerio from "cheerio";

export type MailKind = "APPLIED" | "INTERVIEW" | "OFFER" | "REJECTED";

export type RawMail = {
  from: string;
  subject: string;
  body: string;
};

export type ParsedJobMail = {
  kind: MailKind;
  company: string | null;
  jobTitle: string | null;
};

const ATS_DOMAINS = [
  "ashbyhq.com",
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "smartrecruiters.com",
  "workday.com",
  "myworkday.com",
  "myworkdayjobs.com",
  "personio.de",
  "personio.com",
  "join.com",
  "recruitee.com",
  "softgarden.io",
  "softgarden.de",
  "teamtailor.com",
  "teamtailor-mail.com",
  "workable.com",
  "workablemail.com",
  "bamboohr.com",
  "successfactors.com",
  "successfactors.eu",
  "icims.com",
  "jobvite.com",
  "taleo.net",
  "linkedin.com",
  "indeed.com",
  "indeedemail.com",
  "stepstone.de",
  "xing.com",
  "dvinci.de",
  "dvinci-easy.com",
  "onlyfy.io",
  "prescreen.io",
  "concludis.de",
  "rexx-systems.com",
  "umantis.com",
  "kenjo.io",
  "comeet.co",
  "pinpointhq.com",
  "breezy.hr",
  "jazzhr.com",
  "oraclecloud.com",
  "avature.net",
  "homerun.co",
  "wellfound.com",
  "otta.com",
  "welcometothejungle.com",
  "rippling.com",
  "hibob.com",
  "factorial.co",
  "recruitee-email.com",
  "jobbase.law",
  "aon-assessment.com",
  "maptq.com",
  "hirevue.com",
  "codility.com",
  "hackerrank.com",
  "testgorilla.com",
  "pymetrics.ai",
  "cut-e.com",
  "calendly.com",
  "cal.com",
  "goodtime.io",
  "eightfold.ai",
  "beamery.com",
  "jobylon.com",
  "talention.de",
  "mail.ashbyhq.com",
];

const ATS_NAMES =
  /^(ashby|greenhouse|lever|smartrecruiters|workday|personio|join|recruitee|softgarden|teamtailor|workable|linkedin|indeed|stepstone|xing|calendly|eightfold|notifications?|no-?reply|noreply|mailer)$/i;

const FREE_MAIL = new Set([
  "gmail",
  "googlemail",
  "outlook",
  "hotmail",
  "live",
  "yahoo",
  "gmx",
  "web",
  "icloud",
  "me",
  "proton",
  "protonmail",
  "t-online",
  "aol",
]);

const NON_JOB_CONTEXT =
  /paypal|klarna|ratenzahlung|kredit|credit card|kreditkarte|loan|darlehen|versicherung|insurance|wohnung|apartment|mietvertrag|besichtigung|immobilienscout|immowelt|wg-gesucht|aufenthalt|residence permit|bürgeramt|ausländerbehörde|einwanderung|uni-assist|studiengang|scholarship|stipendium|bank account|konto/i;

const INCOMPLETE_APPLICATION =
  /sign in (?:to|and) (?:continue|finali[sz]e|complete|apply)|finali[sz]e your application|finish your application|complete your application|continue your application|unfinished application|haven't (?:yet )?(?:completed|finished|submitted)|bewerbung (?:abschließen|fortsetzen|vervollständigen)|complete your identity verification/i;

const JOB_ALERT =
  /job ?alert|jobs? (?:for you|you may|you might|matching)|new jobs|recommended jobs|jobempfehlung|neue jobs|stellenangebote für|jobs in your area|is hiring|are hiring|zugeschnittene jobbenachrichtigungen/i;

/** Portal / talent-pool account emails — not a real application confirmation. */
const TALENT_POOL_ONLY =
  /bewerberdatenbank|talent ?pool|karriere.?account (?:erstellt|angelegt)|careers? account (?:created|opened)|welcome to .+ careers|willkommen bei .+ careers|profil (?:angelegt|erstellt).{0,40}recruiting|ein bewerberprofil für dich angelegt|setzte? dein passwort|reset your password.{0,40}(?:career|karriere|recruiting)|verwalte(?:n)? (?:dein|ihr)(?:e)? profil und (?:deine|ihre) bewerbungen/i;

const JOB_TERMS =
  /\b(your application|your candidacy|job application|thank you for applying|thanks for applying|application (?:for|to|at|received|submitted|confirmation|update|status)|(?:deine|ihre|eure)[rn]? bewerbung|bewerbung (?:für|als|bei|an|auf|um|zum|zur)|bewerbungs\w+|beworben|bewerben|eingangsbestätigung|(?:the|this|that|our) (?:position|role|vacancy|opening)|(?:position|role|stelle|job|vacancy|opening) (?:at|bei|as|als)|stellenausschreibung|stellenangebot|ausschreibung|applied|applying|candidacy|candidates?|kandidat\w*|bewerber\w*|recruit\w*|hiring (?:team|manager|process)|talent acquisition|personalabteilung|interview\w*|vorstellungsgespräch|bewerbungsgespräch|kennenlerngespräch|telefoninterview|videointerview|auswahl\w*|selection (?:step|process|round)|lebenslauf|anschreiben|resume|résumé|\bcv\b|absage|zusage|vertragsangebot|arbeitsvertrag)\b/i;

const NON_JOB_SENDER =
  /github\.com|gitlab\.com|bitbucket|atlassian|substack|medium\.com|mailchimp|amazon|paypal|interviewcake|leetcode|(?:^|[.@-])(?:newsletters?|news|marketing|promo|promotions?|shop|store)[.@-]/i;

// Mail sent from a recruiting mailbox (careers@, "Acme Talent Team", karriere@...) is job context on its own
const JOB_SENDER =
  /\b(?:careers?|karriere|jobs?|recruit\w*|talent\w*|hiring|bewerbung\w*|bewerber\w*|personal(?:abteilung)?|hr|people|applicants?|candidates?)\b/i;

// Staffing agencies: a meeting invite from their recruiters is an interview step even without job wording
const RECRUITMENT_AGENCY =
  /(?:^|[.@])(?:adecco(?:group)?|hays|randstad|michaelpage|pagegroup|pageexecutive|roberthalf|manpower(?:group)?|experis|kellyservices|gulp|ferchau|akkodis|modis|amadeus-fire|orizon|dis-ag|avantgarde-experts|brunel|computerfutures|sthree|harveynash|jobvalley|tempton|persona-service|allgeier|etengo|solcom|freelancermap)\.[a-z.]+$/i;

const MEETING_INVITE =
  /teams\.microsoft\.com\/(?:l\/meetup-join|meet)|zoom\.us\/j\/|meet\.google\.com\/|webex\.com\/(?:meet|join)|calendly\.com\/|invitation from google calendar|einladung von google kalender|microsoft teams(?:-besprechung| meeting)/i;

// ---------- text helpers ----------

export function normalizeText(value: string): string {
  return value
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad\u034f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $("style, script, head, title").remove();
  $("br").replaceWith("\n");
  $("p, div, tr, li, h1, h2, h3, h4, h5, h6, table, td").each((_, el) => {
    $(el).append("\n");
  });
  return $.root().text();
}

function stripQuotedReply(body: string): string {
  const marker = body.search(
    /\n\s*(?:On .{5,160} wrote:|Am .{5,160} schrieb.{0,100}:|-{2,}\s*(?:Original Message|Ursprüngliche Nachricht)|Von:\s.+\n\s*Gesendet:|From:\s.+\n\s*Sent:)/i
  );
  return marker > 0 ? body.slice(0, marker) : body;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

const CONDITIONAL =
  /\b(if|in case|once we|whether|unless|should (?:we|your|you|there)|falls|wenn|sollten|sollte|sobald|otherwise|andernfalls|im falle|bei (?:positiver|passender|erfolgreicher))\b/i;

const MAYBE =
  /\b(may|might|could|possibly|eventuell|gegebenenfalls|ggf|möglicherweise|(?:selected|shortlisted|suitable|qualified|successful) (?:candidates?|applicants?)|(?:ausgewählte|geeignete|passende) (?:kandidat|bewerber)\w*)\b/i;

const NOT_AN_INVITE =
  /\b(learn more|read more|find out more|visit|check out|explore|follow us|guide|philosophy|blog|website|homepage|faq|register|registrieren|newsletter|benachrichtigung)\b/i;

// ---------- classification ----------

const REJECTION_PATTERNS: RegExp[] = [
  /not (?:be )?(?:moving|move|going|proceed(?:ing)?|progress(?:ing)?|continu(?:e|ing)) (?:forward|further|ahead|with your)/,
  /won't be (?:moving|proceeding|progressing|continuing|taking)/,
  /(?:decided|chosen|decision|opted) (?:not )?to (?:move|proceed|go|continue|progress) (?:forward |ahead )?with (?:other|another|a different|different)/,
  /decided (?:not to|against) /,
  /(?:move|moving|proceed|proceeding|go|going) (?:forward|ahead) with (?:other|another|a different)/,
  /other (?:candidates?|applicants?)(?:'s|')? (?:whose|who|that|with|more|better|qualifications|profiles?|experience|skills|are|were|was|is)/,
  /closer (?:match|fit|alignment)/,
  /(?:better|more closely|more strongly) (?:match|matches|matched|align|aligns|aligned|suited|fit|fits)/,
  /not (?:in a position|able) to (?:further )?(?:pursue|consider|offer|move|proceed|continue|progress)/,
  /no longer (?:being )?(?:considered|under consideration|in consideration)/,
  /(?:position|role|vacancy|job) (?:has|have) (?:now )?been (?:filled|closed)/,
  /\bunsuccessful\b|\bnot (?:been )?successful\b/,
  /not (?:been )?(?:selected|shortlisted|chosen)/,
  /regret to (?:inform|let you know|tell)/,
  /(?:sorry|sad) to (?:inform|let you know|tell you|share)/,
  /not (?:the right|a good|the best|a) (?:fit|match)/,
  /(?:cannot|can't|are unable to|won't be able to|will not be able to) (?:offer you|consider your|proceed with your|move forward|take your application)/,
  /(?:pursue|pursuing) other (?:candidates|applicants|profiles)/,
  /application (?:was|has been) (?:declined|rejected|unsuccessful)/,
  /(?:gegen|nicht für) (?:sie|dich|ihre bewerbung|deine bewerbung) entschieden/,
  /(?:anderen|andere|einen anderen|eine andere) (?:bewerber|bewerberin|kandidat|kandidatin|kandidaten|bewerbenden)/,
  /\bfür (?:eine?n?|die|den) (?:andere[nrs]?|weitere[nrs]?)\b.{0,40}\bentschieden/,
  /nicht (?:weiter )?(?:berücksichtigen|berücksichtigt|weiterverfolgen|verfolgen|in betracht)/,
  /\babsage\b/,
  /keine (?:positive|erfreuliche) (?:rückmeldung|nachricht|mitteilung)/,
  /nicht in die (?:engere|nächste) (?:auswahl|runde)/,
  /leider (?:mitteilen|absagen|keine|keinen|nicht)/,
  /(?:keinen|keine) (?:job|stelle|position|angebot)\b.{0,80}\banbieten/,
  /nicht (?:mit (?:ihnen|dir) )?(?:fortfahren|weitermachen)/,
  /(?:decided|chosen|opted|elected) to (?:pursue|go with|proceed with|move forward with|continue with) (?:other|another|a different|different|candidates)/,
  /not to (?:progress|advance|proceed with|move forward with) (?:your|you|with your)/,
  /(?:position|role|vacancy) (?:is|has been) (?:no longer|not) (?:available|open)/,
  /(?:unable|not able) to (?:take|move) (?:your application|you) (?:any )?(?:further|forward)/,
  /(?:stelle|position|vakanz)\b.{0,40}\b(?:bereits|inzwischen|anderweitig|schon)\s+(?:\w+\s+)?(?:besetzt|vergeben)/,
  /\b(?:anderweitig|bereits) (?:besetzt|vergeben)\b/,
  /\bden vorzug gegeben\b|\bvorzug geben\b/,
  /\b(?:bedauern|bedauerlicherweise)\b.{0,60}\b(?:mitteilen|mitzuteilen|absage|nicht)\b/,
  /\bnicht (?:mehr )?(?:weiter )?(?:im|in den|in das) (?:auswahlverfahren|bewerbungsprozess|prozess|verfahren)\b/,
  /\bnicht (?:die )?(?:nächste|zweite|weitere) (?:runde|phase|stufe)\b/,
  /\bwe (?:have )?(?:decided|chosen) to (?:go|move|proceed) (?:in )?another direction\b/,
  /\bwill not be (?:progressing|advancing|proceeding) (?:your|with your)\b/,
  /\byour application (?:will not|won't) (?:be )?(?:progressed|taken further|considered further)\b/,
  /\bafter careful (?:consideration|review).{0,80}\b(?:not|unable|unfortunately)\b/,
  /\bleider\b.{0,80}\b(?:absage|absagen|absagen zu müssen|nicht weiter|keine zusage)\b/,
  /\bwir (?:müssen|müssen ihnen|müssen dir)\b.{0,40}\babsagen\b/,
  /\bentscheidung (?:fiel|ist)\b.{0,40}\b(?:zu [gm]unsten|zugunsten|gegen)\b/,
  /\b(?:nicht )?(?:in die engere auswahl|weiter berücksichtigt)\b/,
];

function isRejectionSentence(s: string): boolean {
  if (REJECTION_PATTERNS.some((p) => p.test(s))) return true;
  const sorry = /\b(unfortunately|leider|regret|regrettably|bedauern|bedauerlicherweise)\b/.test(s);
  const negative =
    /\b(not|won't|will not|unable|cannot|can't|nicht|keine|keinen|keiner|keinem|kein|absage)\b|other candidates?|andere[nr]? (?:bewerber|kandidat)/.test(s);
  const aboutReplying =
    /\b(reply|respond|response|individual|individually|each|every|answer|antworten|einzeln|jede|jeden|personally|volume|anzahl)\b/.test(s);
  return sorry && negative && !aboutReplying;
}

function isOfferSentence(s: string): boolean {
  if (/\b(offer letter|job offer|employment offer|offer of employment|arbeitsvertrag|vertragsangebot|vertragsentwurf|vertragsunterlagen)\b/.test(s)) return true;
  if (/(?:pleased|happy|delighted|excited|thrilled) to (?:extend|offer|make) you (?:an |the |a )?(?:offer|position|role)/.test(s)) return true;
  if (/(?:freuen uns|glücklich|freut uns)\b.{0,40}\b(?:ihnen|dir)\b.{0,40}\b(?:anbieten|zusage|zusagen)\b/.test(s)) return true;
  if (/\b(?:positive )?zusage\b.{0,40}\b(?:stelle|position|bewerbung)\b/.test(s) && !/\btermin/.test(s)) return true;
  return (
    /\b(offer|angebot)\b/.test(s) &&
    /\b(pleased|happy|delighted|excited|congratulat\w*|glücklich|freuen uns)\b/.test(s) &&
    !/\b(offer(?:s|ing)? (?:a|an|the)? ?(?:variety|range|flexible|great|competitive))\b/.test(s)
  );
}

function isInterviewSentence(s: string): boolean {
  if (MAYBE.test(s) || NOT_AN_INVITE.test(s)) return false;
  if (/calendly\.com|cal\.com\/|goodtime\.io|ashbyhq\.com\/.*schedul/.test(s)) return true;

  const meetingNoun =
    /\b(interview\w*|vorstellungsgespräch|bewerbungsgespräch|kennenlerngespräch|kennenlernen|gespräch|telefonat|telefoninterview|videointerview|phone screen|screening call|(?:intro|introductory|quick|short|first|video|phone|zoom|teams|discovery) call|call with (?:me|us|our|the)|chat with (?:me|us|our|the)|first round|next round|nächste runde|zweite runde|probearbeiten|probetag|assessment center|auswahlgespräch|persönliches gespräch)\b/;
  const meetingVerb =
    /\b(invite|inviting|invited|invitation|schedule|scheduled|scheduling|book|booked|arrange|arranged|set up|confirmed|confirmation|availability|your available|slot|einladen|einlade|eingeladen|einladung|vereinbaren|vereinbart|termin\w*|angesetzt|bestätigt|bestätigung|gebucht|eingeplant|time that works|move you forward|next stage|nächsten schritt|freue mich auf|freuen uns auf)\b/;
  const meeting = meetingNoun.test(s) && meetingVerb.test(s);

  const moveForward =
    /\b(?:move|moving|progress|advance) (?:you |your application )?(?:forward |on )?to the (?:next|following) (?:stage|step|round)\b|\b(?:in die|zur) nächste(?:n)? (?:runde|phase|stufe)\b/.test(s);

  const assessment =
    /(assessment|online-test|online test|coding challenge|case study|take-home|aufgabe|challenge|test)\b/.test(s) &&
    /\b(complete|finish|take|start|log in|login|einloggen|absolvieren|bearbeiten|durchführen|abschließen|days? to|tage zeit|deadline|frist)\b/.test(s);

  return meeting || moveForward || assessment;
}

const APPLIED_PATTERNS: RegExp[] = [
  /thank(?:s| you)(?: so much| very much)? for (?:applying|your application|submitting|your interest|your recent application|considering)/,
  /thank(?:s| you)(?: so much)? for (?:taking the time|the time) to apply/,
  /(?:application|bewerbung) (?:has been |was |is |ist )?(?:successfully )?(?:received|submitted|sent|eingegangen|erhalten|angekommen|eingetroffen)/,
  /\b(?:application|bewerbung|unterlagen|bewerbungsunterlagen)\b.{0,80}?\b(?:has been|have been|was|were|is|ist|sind|wurde|wurden)\s+(?:\w+\s+){0,4}?(?:received|submitted|sent|eingegangen|erhalten|angekommen|eingetroffen|registriert)\b/,
  /\b(?:unterlagen|bewerbung|bewerbungsunterlagen) haben wir\b.{0,30}\b(?:erhalten|bekommen)/,
  /(?:we|we've|we have) (?:have )?(?:received|got) your (?:application|cv|resume)/,
  /your application (?:was|has been) sent to/,
  /\b(?:dank|danke|bedanken uns|bedanke mich)\b.{0,25}\bfür (?:ihre|deine|dein|ihr|die|eure|das) (?:\w+ )?(?:bewerbung|interesse|unterlagen|bewerbungsunterlagen)/,
  /freuen uns\b.{0,20}\büber (?:ihre|deine|dein|ihr|die) (?:bewerbung|interesse)/,
  /(?:zusendung|übersendung|übermittlung|prüfung|bearbeitung|sichtung) (?:ihrer|deiner) (?:gesamten )?(?:bewerbung|bewerbungsunterlagen|unterlagen)/,
  /(?:ihre|deine) (?:bewerbung|unterlagen) (?:wird|werden)\b.{0,40}\b(?:geprüft|gesichtet|bearbeitet)/,
  /\beingang\b.{0,40}\bbestätigen/,
  /eingangsbestätigung|application (?:confirmation|received)/,
  /(?:delighted|happy|pleased|glad|excited) (?:to (?:see|receive|have received)|with|about) your application/,
  /thank you (?:in advance )?for the time and effort/,
  /(?:bewerbung|application) (?:wurde |was |has been )?(?:registriert|registered)/,
  /your application has made it/,
  /we(?:'ll| will| are going to)? (?:carefully |now )?(?:review|be reviewing|look at|assess|evaluate) your (?:application|profile|cv|resume|submission)/,
  /your (?:application|profile|submission) (?:is|has been|will be) (?:now )?(?:under review|being reviewed|in review|reviewed|forwarded|passed on)/,
  /(?:you(?:'ve| have)?|you) (?:successfully )?(?:applied|submitted (?:an|your) application) (?:for|to)\b/,
  /\bapplication (?:submitted|complete|completed|confirmed)\b/,
  /\bconfirm(?:ation|ing|s)? (?:of |that we (?:have )?received )?(?:your|the) (?:application|submission)/,
  /(?:sie haben|du hast) (?:sich|dich) (?:erfolgreich )?(?:bei uns |bei [a-z][\w&.-]* )?(?:\w+ ){0,6}?beworben/,
  /\b(?:bewerbung|unterlagen|bewerbungsunterlagen) (?:wurde |wurden |ist |sind )?(?:erfolgreich )?(?:übermittelt|versendet|versandt|abgeschickt|eingereicht|weitergeleitet)/,
  /\bbestätigung (?:ihrer|deiner|der|eurer) bewerbung/,
  /\bwir (?:werden|möchten|wollen) (?:ihre|deine|die) (?:bewerbung|unterlagen|bewerbungsunterlagen) (?:\w+ ){0,3}?(?:prüfen|sichten|ansehen|anschauen|bearbeiten|durchsehen)/,
  /\b(?:sehen|schauen) (?:uns )?(?:ihre|deine) (?:bewerbung|unterlagen)\b.{0,30}\ban\b/,
  /\b(?:ihre|deine) (?:bewerbung|unterlagen) (?:ist|sind|liegt|liegen) (?:uns )?(?:nun |jetzt )?(?:vor|in (?:bearbeitung|prüfung))\b/,
  /\bwe (?:have )?successfully received\b/,
  /\bthanks? for (?:your )?(?:cv|resume|résumé|submission)\b/,
  /\b(?:application|submission) (?:is )?(?:now )?(?:with|in) (?:our|the) (?:recruiting|hiring|talent)\b/,
  /\bwir (?:haben|hatten) (?:ihre|deine|eure) (?:bewerbung|unterlagen|bewerbungsunterlagen)\b/,
  /\b(?:ihre|deine) bewerbung ist (?:bei uns |sicher )?(?:angekommen|eingegangen|eingetroffen)\b/,
  /\b(?:vielen|herzlichen|besten) dank.{0,30}\b(?:bewerbung|interesse|unterlagen)\b/,
  /\binteresse an (?:einer |der |unserer )?(?:stelle|position|mitarbeit|tätigkeit|karriere)\b/,
];

/** Strong subject lines that are enough even when the body is thin. */
function kindFromSubject(subject: string): MailKind | null {
  const s = subject.toLowerCase();

  if (
    /\babsage\b/.test(s) ||
    /\brejection\b/.test(s) ||
    /\bunsuccessful application\b/.test(s) ||
    /\bapplication (?:update|status).{0,40}\b(?:unsuccessful|not selected|rejected)\b/.test(s) ||
    /\b(?:not moving forward|decision on your application)\b/.test(s)
  ) {
    return "REJECTED";
  }

  if (
    /\b(?:offer letter|job offer|employment offer|offer of employment)\b/.test(s) ||
    /\b(?:arbeitsvertrag|vertragsangebot|vertragsunterlagen)\b/.test(s) ||
    (/\bzusage\b/.test(s) && !/\btermin|gespräch|interview/.test(s))
  ) {
    return "OFFER";
  }

  if (
    /\b(?:vorstellungsgespräch|bewerbungsgespräch|kennenlerngespräch|telefoninterview|videointerview)\b/.test(s) ||
    /\b(?:interview|screening call|assessment(?: center)?|coding challenge)\b/.test(s) ||
    /\beinladung (?:zum|zu (?:einem|einer)|für)\b/.test(s) ||
    /\b(?:bestätigt|confirmed|confirmation)\b.{0,40}\b(?:gespräch|interview|termin)\b/.test(s) ||
    /\binterview (?:invitation|invite|scheduled|confirmed)\b/.test(s)
  ) {
    return "INTERVIEW";
  }

  if (
    /\beingangsbestätigung\b/.test(s) ||
    /\bbestätigung (?:ihrer|deiner|der|eurer) bewerbung\b/.test(s) ||
    /\bconfirmation of your application\b/.test(s) ||
    /\bapplication (?:received|submitted|confirmation|confirmed)\b/.test(s) ||
    /\bthank(?:s| you) for applying\b/.test(s) ||
    /\b(?:danke|dank) für (?:ihre|deine|dein|ihr|die) bewerbung\b/.test(s) ||
    /\b(?:ihre|deine) bewerbung (?:bei|an|auf|für)\b/.test(s) ||
    /\byour application (?:as|for|to|at)\b/.test(s) ||
    /\bbewerbung (?:bei|an|auf|für|als)\b/.test(s) ||
    /\bwe received your application\b/.test(s)
  ) {
    return "APPLIED";
  }

  return null;
}

function classify(subject: string, body: string): MailKind | null {
  const sentences = splitSentences(`${subject}\n${body}`).map((s) =>
    s.toLowerCase().replace(/(?<=\p{L})[*:_](?:innen|in|n|r|e)\b/gu, "")
  );
  const usable = sentences.filter((s) => !CONDITIONAL.test(s));
  const statements = usable.filter((s) => !s.endsWith("?"));

  if (usable.some(isRejectionSentence)) return "REJECTED";
  if (usable.some(isOfferSentence)) return "OFFER";
  if (usable.some(isInterviewSentence)) return "INTERVIEW";
  if (statements.some((s) => APPLIED_PATTERNS.some((p) => p.test(s)))) return "APPLIED";

  // Fall back to clear subject lines (common for short ATS emails)
  return kindFromSubject(subject);
}

// ---------- sender ----------

type Sender = { name: string; email: string; domain: string; domainBase: string };

function parseSender(from: string): Sender {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const email = (match?.[2] ?? from).trim().toLowerCase();
  const name = (match?.[1] ?? "").trim();
  const domain = email.split("@")[1] ?? "";
  const labels = domain.split(".");
  let domainBase = labels.length >= 2 ? labels[labels.length - 2] : labels[0] ?? "";
  if (labels.length > 2 && ["co", "com"].includes(domainBase)) {
    domainBase = labels[labels.length - 3];
  }
  return { name, email, domain, domainBase };
}

function isAtsDomain(domain: string): boolean {
  return ATS_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

// ---------- company ----------

const TEAM_SUFFIX =
  /\s*[-|–,]?\s*\b(hiring team|recruiting team|recruitment team|talent acquisition(?: team)?|talent team|talent|people team|people & culture|hr team|human resources|careers?(?: team)?|karriere|jobs?|recruiting|recruitment|team|hr|bewerbermanagement|personalabteilung)\s*$/i;
const TEAM_PREFIX = /^\s*(karriere|careers?|jobs?|recruiting|hiring|team|hr)\s+(?:bei\s+|at\s+)?/i;
const LEGAL_FORM = /\b(gmbh|ag|se|kg|ug|inc|ltd|llc|plc|corp|co\.? kg|group|holding)\b\.?/i;
const GENERIC_COMPANY =
  /^(us|our team|the team|you|your|this|the position|the role|a role|our company|unserem unternehmen|uns|team|the company|unser team|our|system|hr system|portal|support|service|info|admin|noreply|talent acquisition|recruiting|recruitment|human resources|personalabteilung|bewerbermanagement|people|people & culture|hiring|careers?|karriere|eingangsbestätigung|confirmation|update|feedback|this time|that time|the moment|this point|this stage|present|now|diesem zeitpunkt|dieser stelle)$/i;

const JOB_TITLE_WORD =
  /\b(?:engineer|developer|entwickler\w*|manager\w*|analyst\w*|tester|designer\w*|consultant|berater\w*|specialist|spezialist\w*|intern|internship|praktik\w*|werkstudent\w*|associate|assistant|assistenz|architect|scientist|lead|referent\w*|sachbearbeiter\w*|projektleit\w*|koordinator\w*|administrator|support|trainee|junior|senior)\b/i;

function stripEmoji(value: string): string {
  return value.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim();
}

function cleanCompany(raw: string | undefined | null, ownerNames: string[]): string | null {
  if (!raw) return null;
  let value = stripEmoji(raw)
    .replace(/\s*\((?:id|ref|req|job id|kennziffer)\b[^)]*\)/gi, "")
    .split(/\s*(?:[!?,;:|]|\.\s|\.$| - | – | — |\s\/\/\s)\s*/)[0]
    .split(/\s+(?:for|as|and|with|about|regarding|to|und|für|als|zur|zum)\s+/i)[0]
    .split(
      /\s+(?:ist|wurde|sind|hat|haben|erhalten|eingegangen|angekommen|eingetroffen|registriert|received|submitted|is|was|has)\b/i
    )[0]
    .replace(/^(?:the|die|der|dem|das)\s+/i, "")
    .replace(/^(?:join|joining)\s+/i, "")
    .replace(/'s$/i, "")
    .replace(/\s+(?:team|family|crew)$/i, "")
    .replace(/[.\s]+$/, "")
    .trim();

  value = value.replace(TEAM_SUFFIX, "").replace(TEAM_PREFIX, "").trim();

  if (!value || value.length < 2 || value.length > 50) return null;
  if (value.split(/\s+/).length > 6) return null;
  if (GENERIC_COMPANY.test(value)) return null;
  if (/\b(application|bewerbung|position|role|stelle|applying|thank|danke)\b/i.test(value)) return null;
  if (ownerNames.some((n) => n && value.toLowerCase() === n.toLowerCase())) return null;
  return value;
}

function companyFromDisplayName(sender: Sender, strongOnly: boolean): string | null {
  const name = stripEmoji(
    sender.name
      .replace(/["']/g, "")
      .replace(/\s*\((?:via|über|by)\s+[^)]+\)/i, "")
      .split("/")[0]
  );
  if (!name || name.includes("@")) return null;
  if (/no-?reply|notification|do not reply|donotreply|mailer/i.test(name)) return null;

  const fromCompany = name.match(/^[\p{L}.-]+(?:\s+[\p{L}.-]+)?\s+(?:from|von|at|bei|@)\s+(.{2,50})$/iu);
  if (fromCompany && !ATS_NAMES.test(fromCompany[1].trim())) return fromCompany[1].trim();

  const hadTeam = TEAM_SUFFIX.test(name) || TEAM_PREFIX.test(name);
  let stripped = name;
  for (let i = 0; i < 3; i++) {
    stripped = stripped.replace(TEAM_SUFFIX, "").replace(TEAM_PREFIX, "").trim();
  }
  if (!stripped || ATS_NAMES.test(stripped)) return null;
  if (strongOnly) return hadTeam ? stripped : null;

  const personLike =
    /^[A-ZÄÖÜ][a-zäöüß]+(?:[- ][A-ZÄÖÜ][a-zäöüß]+){1,2}$/.test(stripped) &&
    !LEGAL_FORM.test(stripped) &&
    !stripped.toLowerCase().replace(/\s+/g, "").includes(sender.domainBase);
  if (personLike) return null;
  return stripped;
}

const SUBJECT_COMPANY_PATTERNS: RegExp[] = [
  /\b(?:interview|vorstellungsgespräch|bewerbungsgespräch|kennenlerngespräch|gespräch|call|meeting)\s+(?:mit|with)\s+(.+?)(?=\s+(?:am|on|um|at|für|for|zum|zur)\b|\s*[,|–—(]|$)/i,
  /\b(?:applying|application|applied|apply)\s+(?:to|at|with)\s+(.+)$/i,
  /\b(?:role|position|job|stelle)\s+(?:at|bei)\s+(.+)$/i,
  /\bbewerbung\s+(?:bei|an)\s+(?:der\s+|dem\s+|die\s+)?(.+)$/i,
  /\bsent to\s+(.+)$/i,
];

const BODY_COMPANY_PATTERNS: RegExp[] = [
  /\b(?:applying|applied|application)\s+(?:to|at|with)\s+([^\n.,!;:]{2,60})/i,
  /\b(?:role|position|job|opportunity|stelle)\s+(?:at|bei)\s+([^\n.,!;:]{2,60})/i,
  /\bbewerbung\s+(?:bei|an)\s+(?:der\s+|dem\s+|die\s+)?([^\n.,!;:]{2,60})/i,
  /\bsent to\s+([^\n.,!;:]{2,60})/i,
  /\binterest in\s+(?:joining\s+)?([A-Z][^\n.,!;:]{1,50})/,
  /\bjoin(?:ing)?\s+([A-Z][^\n.,!;:]{1,50})/,
];

function companyFromSubjectSplit(subject: string, ownerNames: string[]): string | null {
  const clean = stripEmoji(subject).replace(/^(?:re|fwd?|aw|wg):\s*/i, "");
  const update = clean.match(/^(.{2,40}?)\s+(?:application|bewerbung)\s+(?:update|status)/i);
  if (update) return cleanCompany(update[1], ownerNames);

  const split = clean.match(/^(.{2,80}?)\s*(?:\||–|—| - )\s*(.+)$/);
  if (!split) return null;
  const [, left, right] = split;
  const term =
    /(application|bewerbung|applying|thank|danke|interest|update|feedback|rückmeldung|eingangsbestätigung|confirmation|assessment)/i;
  const looksLikeTitle = (s: string) =>
    /\(\s*(?:m|w|f|d|x)\s*\//i.test(s) || /\bgenders?\b/i.test(s) || JOB_TITLE_WORD.test(s);
  if (!term.test(left) && term.test(right) && !looksLikeTitle(left)) return cleanCompany(left, ownerNames);
  if (term.test(left) && !term.test(right) && !looksLikeTitle(right)) return cleanCompany(right, ownerNames);
  return null;
}

const SIGN_OFF =
  /\b(?:[Yy]our|[Dd]ein|[Dd]eine|[Ii]hr|[Ii]hre|[Ee]uer|[Tt]he|[Bb]est,?|[Rr]egards,?|[Gg]rüße,?)\s+([A-Z][\w&.+-]*(?:\s+[A-Z][\w&.+-]*){0,3}?)(?:\s+|-)(?:(?:[Rr]ecruiting|[Hh]iring|[Rr]ecruitment|[Tt]alent [Aa]cquisition|[Tt]alent|[Pp]eople & [Cc]ulture|[Pp]eople|HR|[Kk]arriere)\s+)?[Tt]eam\b/;

const SIGN_OFF_OF =
  /\b(?:[Yy]our|[Dd]ein|[Dd]eine|[Ii]hr|[Ii]hre|[Ee]uer|[Tt]he)\s+(?:[\p{L}&]+\s+)?(?:[Tt]eam|[Rr]ecruiting|HR)\s+(?:von|der|des|bei|at|of|from)\s+([A-Z][\w&.+-]*(?:\s+[A-Z][\w&.+-]*){0,3})/u;

function companyFromSignOff(body: string, ownerNames: string[]): string | null {
  const tail = body.slice(-2500);
  const head = body.slice(0, 2500);
  for (const text of [head, tail]) {
    const found =
      cleanCompany(text.match(SIGN_OFF)?.[1], ownerNames) ?? cleanCompany(text.match(SIGN_OFF_OF)?.[1], ownerNames);
    if (found) return found;
  }
  return null;
}

function extractCompany(
  sender: Sender,
  subject: string,
  body: string,
  ownerNames: string[]
): string | null {
  const subj = stripEmoji(subject);
  for (const pattern of SUBJECT_COMPANY_PATTERNS) {
    const found = cleanCompany(subj.match(pattern)?.[1], ownerNames);
    if (found) return found;
  }

  const team = cleanCompany(companyFromDisplayName(sender, true), ownerNames);
  if (team) return team;

  // ATS display names like "Companion Group Ltd/QA Tester" are "Company/Job title"
  const slash = sender.name.replace(/["']/g, "").match(/^([^/]{2,60})\/(.{2,})$/);
  if (slash) {
    const found = cleanCompany(slash[1], ownerNames);
    if (found) return found;
  }

  const signOff = companyFromSignOff(body, ownerNames);
  if (signOff) return signOff;

  const head = body.slice(0, 2500);
  for (const pattern of BODY_COMPANY_PATTERNS) {
    const found = cleanCompany(head.match(pattern)?.[1], ownerNames);
    if (found) return found;
  }

  const split = companyFromSubjectSplit(subject, ownerNames);
  if (split) return split;

  const display = cleanCompany(companyFromDisplayName(sender, false), ownerNames);
  if (display) return display;

  if (sender.domainBase && !isAtsDomain(sender.domain) && !FREE_MAIL.has(sender.domainBase)) {
    const base = sender.domainBase.length > 8 ? sender.domainBase.replace(/group$/, "") : sender.domainBase;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  return null;
}

// ---------- job title ----------

const TITLE_STOP =
  /\b(you|your|we|us|our|taking|time|thank|thanks|application|applying|apply|applied|interest|opportunity|company|unternehmen|ihre|ihr|deine|dein|uns|unser|unsere|this|that|received|reviewing|team at|the|any|similar|roles|positions)\b/i;

export function cleanTitle(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const value = raw
    .replace(/\s*[([]?\s*(?:m|w|f|d|x|div|i|a)\s*\/\s*(?:m|w|f|d|x|div|i)(?:\s*\/\s*(?:m|w|f|d|x|div|i|ka))*\s*[)\]]?/gi, "")
    .replace(/\(?\s*all genders?\s*\)?/gi, "")
    .replace(/\(\s*(?:gn|mwd|wmd|fmd)\s*\)/gi, "")
    .replace(/\s*\((?:start|id|ref|req|job id|kennziffer|referenz)\b[^)]*\)/gi, "")
    .replace(
      /\s+(?:im|in|ab|from|starting)\s+(?:jan\w*|feb\w*|märz|mar\w*|apr\w*|mai|may|jun\w*|jul\w*|aug\w*|sep\w*|okt\w*|oct\w*|nov\w*|dez\w*|dec\w*)\s+\d{4}/gi,
      ""
    )
    .replace(/\s+ab sofort\b/gi, "")
    .replace(/["']/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–:|,.]+|[\s\-–:|,.!]+$/g, "")
    .replace(/^(?:(?:the|a|an|our|die|den|der)\s+)?(?:(?:position|role|stelle|job|vacancy)\s+(?:of|as|als)\s+)/i, "")
    .replace(/^(?:ausschreibung|position|stelle)\s+(?=\S+\s*\S)/i, "")
    .replace(/^(?:(?:bewerbung|application)\s+(?:als|für|auf|as|for)\s*:?\s+(?:(?:die|den|das|the)\s+)?)/i, "")
    .replace(/^(?:as|als)\s+/i, "")
    .trim();

  if (/^(?:at|bei|with|to|in|for)\b/i.test(value)) return null;
  if (/^(?:die|eine|einer|der|the|a|an|this|diese|unsere?)\s+\S+$/i.test(value)) return null;
  if (value.length < 2 || value.length > 80) return null;
  if (value.split(/\s+/).length > 10) return null;
  if (!/[a-zäöü]/i.test(value)) return null;
  if (TITLE_STOP.test(value)) return null;
  return value;
}

const TITLE_PATTERNS: RegExp[] = [
  /\b(?:for|in|as|als|für|auf)\s*:?\s+(?:(?:the|our|a|an|die|den)\s+)?"?([^\n.!?"]{3,90}?)\s*\((?:m|w|f|d|x|all|div|gn)[^)]{0,15}\)/gi,
  /\b(?:stelle|position|rolle|ausschreibung)\s+(?:als\s+)?"?([^\n.!?"]{3,90}?)\s*\((?:m|w|f|d|x|all|div|gn)[^)]{0,15}\)/gi,
  /\b(?:for|as|in|to)\s+(?:(?:the|our|a|an|this)\s+)?(?:position|role|job|vacancy|opening|stelle)\s*(?:of|as|als|:)?\s*"?(.{3,90}?)"?(?=\s+(?:at|bei|with|in|here|role|position|job)\b|\s*[.,!;:\n(]|\s+[-–|/]\s|$)/gi,
  /\b(?:for|as|in|to|about)\s+(?:(?:the|our|a|an|this)\s+)?"?(.{3,90}?)"?\s+(?:position|role|job|vacancy|opening|stelle)\b/gi,
  /\b(?:position|stelle|tätigkeit)\s+als\s+"?(.{3,90}?)"?(?=\s+(?:bei|in|zum|an|im|anbieten|anzubieten|zu|ab|besetzen)\b|\s*[.,!;:\n]|$)/gi,
  /\bbewerbung\s+(?:als|für)\s+(?:die position\s+(?:als\s+)?|die stelle\s+(?:als\s+)?)?"?(.{3,90}?)"?(?=\s+(?:bei|in|zum|an|im)\b|\s*[.,!;:\n]|$)/gi,
];

function firstValidTitle(text: string, company: string | null): string | null {
  for (const pattern of TITLE_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text))) {
      const title = cleanTitle(match[1]);
      if (title && (!company || !sameCompany(title, company))) return title;
      pattern.lastIndex = match.index + 1;
    }
  }
  return null;
}

function extractTitle(sender: Sender, subject: string, body: string, company: string | null): string | null {
  const subj = stripEmoji(subject)
    .replace(/^(?:(?:re|fwd?|aw|wg|automatic reply|automatische antwort|auto-reply|abwesenheitsnotiz)\s*:\s*|\[[^\]]{1,10}\]\s*)+/i, "");

  const titleFirst = subj.match(/^(.{3,120}?\(\s*(?:m|w|f|d|x)\s*\/[^)]*\))\s*(?:\||–|—| - )\s*(.+)$/i);
  if (titleFirst) {
    const title = cleanTitle(titleFirst[1]);
    if (title) return title;
  }

  for (const segment of [subj, ...subj.split(/\s*[|–—]\s*| - /)]) {
    const fromPatterns = firstValidTitle(segment, company);
    if (fromPatterns) return fromPatterns;
    const labelled = segment.match(/\bapplication\s*(?:for\s*)?[:\-–]\s*(.{3,90})$/i) ??
      segment.match(
        /^(?:your\s+)?application\s+(?!(?:update|status|received|confirmation|to|at|with|for|bei|an)\b)(.{3,90})$/i
      );
    const title = cleanTitle(labelled?.[1]);
    if (title && (!company || !sameCompany(title, company))) return title;
  }

  const slashTitle = cleanTitle(sender.name.replace(/["']/g, "").match(/^[^/]{2,60}\/(.{2,})$/)?.[1]);
  if (slashTitle && (!company || !sameCompany(slashTitle, company))) return slashTitle;

  if (sender.domain.endsWith("linkedin.com")) {
    const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
    const idx = lines.findIndex((l) => /was sent to/i.test(l));
    if (idx >= 0) {
      for (const line of lines.slice(idx + 1, idx + 4)) {
        if (company && line.toLowerCase() === company.toLowerCase()) continue;
        const title = cleanTitle(line);
        if (title) return title;
      }
    }
  }

  return firstValidTitle(body.slice(0, 3000), company);
}

// ---------- entry point ----------

export function explainJobMail(
  mail: RawMail,
  ownerNames: string[] = []
): { parsed: ParsedJobMail | null; skipped?: string } {
  const subject = normalizeText(mail.subject);
  const body = normalizeText(stripQuotedReply(mail.body));
  const sender = parseSender(mail.from);

  const header = `${mail.from}\n${subject}`;
  if (NON_JOB_CONTEXT.test(header)) return { parsed: null, skipped: "non-job context" };
  if (NON_JOB_SENDER.test(sender.email)) return { parsed: null, skipped: "non-job sender" };
  if (JOB_ALERT.test(subject) || /jobalerts?-noreply/i.test(sender.email)) return { parsed: null, skipped: "job alert" };
  if (TALENT_POOL_ONLY.test(`${subject}\n${body.slice(0, 1200)}`))
    return { parsed: null, skipped: "talent pool / portal account" };
  if (INCOMPLETE_APPLICATION.test(`${subject}\n${body.slice(0, 1500)}`))
    return { parsed: null, skipped: "incomplete application" };

  const agencyInvite = RECRUITMENT_AGENCY.test(sender.domain) && MEETING_INVITE.test(`${subject}\n${body}`);
  const jobSender = JOB_SENDER.test(`${sender.name} ${sender.email.split("@")[0]}`) || isAtsDomain(sender.domain);
  if (!agencyInvite && !jobSender && !JOB_TERMS.test(`${subject}\n${body.slice(0, 3000)}`))
    return { parsed: null, skipped: "no job terms" };

  const kind = classify(subject, body) ?? (agencyInvite ? "INTERVIEW" : null);
  if (!kind) return { parsed: null, skipped: "no status sentence" };

  const company = extractCompany(sender, subject, body, ownerNames);
  const jobTitle = extractTitle(sender, subject, body, company);

  return { parsed: { kind, company, jobTitle } };
}

export function parseJobMail(mail: RawMail, ownerNames: string[] = []): ParsedJobMail | null {
  return explainJobMail(mail, ownerNames).parsed;
}

// ---------- matching helpers ----------

export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(gmbh|ag|se|kg|ug|inc|ltd|llc|plc|corp|co|group|holding|germany|deutschland|berlin|europe|de)\b/g, "")
    .replace(/[^a-z0-9äöü]/g, "");
}

export function sameCompany(a: string, b: string): boolean {
  const ka = companyKey(a);
  const kb = companyKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return short.length >= 3 && long.startsWith(short);
}

function titleTokens(title: string): Set<string> {
  return new Set(
    (cleanTitle(title) ?? title)
      .toLowerCase()
      .split(/[^a-z0-9äöüß+#]+/)
      .filter((t) => t.length > 1 && !["junior", "senior", "the", "and", "of"].includes(t))
  );
}

export function similarTitle(a: string, b: string): boolean {
  const ta = titleTokens(a);
  const tb = titleTokens(b);
  if (!ta.size || !tb.size) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / Math.min(ta.size, tb.size) >= 0.6;
}
