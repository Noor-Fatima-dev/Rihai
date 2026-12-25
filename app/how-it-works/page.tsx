import type { Metadata } from "next";
import { Badge, Card, Page } from "@/app/components/ui";

export const metadata: Metadata = { title: "How Rihai uses AI and your data" };

type Who = "Person" | "AI" | "Code";
const WHO_TONE = { Person: "blue", AI: "amber", Code: "green" } as const;

const PIPELINE: { who: Who; title: string; body: string; built: boolean; note?: string }[] = [
  { who: "Person", title: "A family member uploads the FIR", body: "A photo or PDF, with their contact details and consent.", built: true },
  { who: "AI", title: "AI reads the FIR twice", body: "Google's Gemini model reads the page two independent times and returns the FIR number, date, station, district, sections and a one-line summary of the allegation. It is not asked for any names.", built: true },
  { who: "Code", title: "A program compares and checks", body: "It compares the two readings field by field and flags every difference. It rejects a summary that implies guilt, includes a name or contains a phone or ID number.", built: true },
  { who: "Person", title: "The family confirms each detail", body: "They see what was read, where the readings differed, and can correct anything. Only confirmed details are saved to the case.", built: true },
  { who: "Code", title: "Tested rules work out the bail position and priority", body: "The same facts always give the same answer. AI is not involved in this step. It lists what is still unknown instead of guessing.", built: true },
  { who: "Person", title: "A lawyer reviews and takes the case", body: "Lawyers see cases ranked by urgency, with the FIR beside every fact and where each fact came from.", built: true },
  { who: "AI", title: "Voice answers", body: "Instead of typing, a family member speaks an answer in Urdu, Punjabi or English. The AI turns it into text and picks from a fixed set of answers; a word-list check in code must agree; the person sees what was understood and confirms before it is used. The recording is not kept.", built: true, note: "Tested with synthetic Urdu speech only" },
  { who: "Code", title: "Urdu and English interface, with spoken Urdu", body: "The family screens are in Urdu (right to left) and English. Questions and explanations can be played as Urdu audio made ahead of time, so nothing is improvised.", built: true, note: "Wording and audio awaiting native-speaker review" },
  { who: "Person", title: "Interview: only what is missing, a few questions at a time", body: "The rules engine lists what is still unknown. The family is asked those questions in small groups and can speak all the answers at once or tap each one. Every spoken answer must be backed by the exact words said, checked in code. A question left blank is asked once more, then recorded as \"don't know\".", built: true, note: "Tested with synthetic and generated voices only" },
  { who: "Code", title: "Legal reference check", body: "Every provision and offence the rules engine relied on is listed for the lawyer from a curated table in the app. The AI never supplies a citation.", built: true, note: "Table not yet reviewed by a lawyer" },
  { who: "AI", title: "Formal case brief, drafted for a lawyer", body: "A brief is assembled by code from the confirmed facts, each tagged with its source. An AI writes one paragraph, the statement of facts. Code rejects it if it adds a number that is not in the facts, cites a law, or asserts guilt or predicts an outcome. The lawyer must read, edit and approve it; editing withdraws the approval.", built: true, note: "Needs the latest database migration; lawyer review required" },
  { who: "AI", title: "Bail application drafting", body: "Starting text for a bail application. A lawyer must edit and approve it.", built: false },
];

const COLLECTED = [
  ["Name of the person, and the FIR photo or PDF", "To understand the case", "You, and signed-in legal aid lawyers choosing which case to take"],
  ["Your name, phone number, relationship and language", "So a lawyer can reach you", "Only the lawyer who takes your case"],
  ["Answers: arrest date, bail, age, sex, health, lawyer", "To work out the bail position", "You, and signed-in lawyers"],
  ["Messages with your lawyer", "To stay in touch", "You and your lawyer"],
  ["Spoken answers (only if you allow AI)", "To answer by speaking instead of typing", "Not stored. The audio is sent to Google's Gemini to be understood; only the answer you confirm is saved."],
];

const SAFEGUARDS: [string, string][] = [
  ["Files are private", "Stored in a private bucket. Links to open a file expire after 10 minutes."],
  ["The database enforces who sees what", "Access rules live in the database itself, not only in the screens, and were tested: a stranger, another family, or a lawyer who has not taken the case cannot read your contact details."],
  ["You can see who looked", "Each time a lawyer opens your case it is recorded, and your case page shows it. Entries can only be written by a database function that checks the caller."],
  ["Separate consent for AI", "AI reading is optional and has its own checkbox. Without it, nothing is sent to an AI service. We record which wording of the consent you agreed to."],
  ["Minimum data to the AI", "The AI is never asked for names and is told to leave them out of its summary. A program rejects any summary containing the person's name or a long number. The FIR image itself, which the AI sees, may still contain names."],
  ["Limits on AI use", "Each person can start a limited number of AI readings per hour, and voice answers are limited too."],
  ["Voice answers are double-checked", "The AI's answer must be one of the allowed values, and a fixed word list in code must find the matching words in what was said. If not, the answer is rejected. We found the AI would otherwise read \"released on bail\" as a yes to \"still in custody?\"."],
  ["The brief cannot slip past a lawyer", "A brief is visible only to the lawyer who took the case, is always labelled a draft not for filing, and any edit withdraws its approval. Approval is recorded in the case history.", ],
  ["Voice recordings are not kept", "A spoken answer is sent for understanding and then discarded. Only the answer you confirm is saved."],
  ["Encryption", "Traffic uses HTTPS. Stored data and files are encrypted at rest by our database host (Supabase, AES-256). We have not added our own encryption layer."],
  ["Delete everything, any time", "One button removes the files first, then the case, contact details, messages and history. A deletion record keeps only the case code, with no personal data."],
  ["Browser protections", "Security headers stop the site being embedded in other pages and limit camera and microphone use to this site."],
];

const LIMITS = [
  "This test version uses Google's free AI service. Google's terms say that on the free service it may use what is sent to improve its products, and that people may read it. Google's terms say paid usage is not used that way, so a real launch would use the paid service. Until then, upload sample documents only.",
  "AI can misread handwriting, and in testing two readings of the same FIR sometimes differed. That is why every FIR is read twice and a person confirms the result.",
  "The Urdu wording and the Urdu audio were written and generated by the Rihai assistant and have not yet been reviewed by a native speaker or a lawyer. The audio is AI-generated speech. Voice answers were tested with synthetic Urdu speech, not real voices on a noisy phone, and Punjabi has not been tested.",
  "The case brief is a draft to help a lawyer, not a legal document. Its AI paragraph passed our checks in the runs we tried, but that is a small sample, and the checks catch invented numbers, cited laws and loaded wording, not every possible mistake. The legal provisions it lists are short paraphrases written without a lawyer's review.",
  "The list of offences, with bailability and punishment, is starting data that a lawyer has not yet reviewed. Every result says so.",
  "Opening a case with a case code and phone number is a stopgap. Phone verification (OTP) and Google sign-in are planned.",
  "Where data is hosted, and how long it is kept, are not yet decided. Nothing is deleted automatically yet; families can delete their case at any time.",
  "Rihai is not legal advice. It does not decide guilt and cannot promise release. A lawyer reviews every case.",
];

export default function HowItWorks() {
  return (
    <Page wide>
      <h1 className="text-3xl font-bold">How Rihai uses AI and your data</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">
        The AI reads and writes text. A program checks it. A person confirms it. A lawyer reviews it.
        The decisions about bail are made by tested rules, never by AI.
      </p>

      <h2 className="mt-10 text-xl font-bold">The pipeline</h2>
      <ol className="mt-4 grid gap-3">
        {PIPELINE.map((s, i) => (
          <li key={s.title}>
            <Card className={`flex gap-4 !p-4 ${s.built ? "" : "border-dashed bg-stone-50"}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">{i + 1}</span>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{s.title}</h3>
                  <Badge tone={WHO_TONE[s.who]}>{s.who === "AI" ? "AI" : s.who === "Code" ? "Program" : "Person"}</Badge>
                  <Badge tone={s.built ? "green" : "neutral"}>{s.built ? "Built" : "Planned"}</Badge>
                  {s.note && <Badge tone="amber">{s.note}</Badge>}
                </div>
                <p className="mt-1 text-sm text-muted">{s.body}</p>
              </div>
            </Card>
          </li>
        ))}
      </ol>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">What the AI does</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            <li>Reads text from a photographed FIR, including Urdu.</li>
            <li>Writes a one-sentence neutral summary of the allegation.</li>
            <li>Later: turns spoken answers into text, and drafts text for a lawyer to edit.</li>
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">What the AI never does</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            <li>Decide the bail category or the priority.</li>
            <li>Say anyone is guilty, or promise release.</li>
            <li>Save anything without a person confirming it.</li>
            <li>Fill in a missing fact. Unknown stays unknown.</li>
          </ul>
        </Card>
      </div>

      <h2 className="mt-10 text-xl font-bold">What we collect, and who can see it</h2>
      <div tabIndex={0} role="region" aria-label="What we collect, and who can see it" className="mt-4 overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead className="border-b border-line bg-stone-50 text-muted">
            <tr><th className="px-4 py-3">What</th><th>Why</th><th className="pr-4">Who can see it</th></tr>
          </thead>
          <tbody>
            {COLLECTED.map(([what, why, who]) => (
              <tr key={what} className="border-b border-line last:border-0 align-top">
                <td className="px-4 py-3">{what}</td><td className="py-3 pr-3">{why}</td><td className="py-3 pr-4">{who}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-muted">
        We do not ask for ID card numbers, home addresses, photos of the person or location. There are no
        advertising or tracking scripts. The FIR itself may contain names and addresses, because it is the
        police document.
      </p>

      <h2 className="mt-10 text-xl font-bold">Safeguards that are built</h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {SAFEGUARDS.map(([title, body]) => (
          <li key={title}><Card className="h-full !p-4"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted">{body}</p></Card></li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-bold">Known limits</h2>
      <ul className="mt-4 list-disc pl-5 text-sm">
        {LIMITS.map((l) => <li key={l} className="mt-2">{l}</li>)}
      </ul>
      <p className="mt-6 text-xs text-muted">
        Provider terms referred to: Google&apos;s Gemini API Additional Terms (ai.google.dev/gemini-api/terms) and
        Supabase&apos;s security page (supabase.com/security).
      </p>
    </Page>
  );
}
