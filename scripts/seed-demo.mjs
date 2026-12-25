// Adds eight FICTIONAL cases to the database so the lawyer dashboard has something
// realistic to rank during a demo. Every name, number and date is invented.
//
//   npm run seed:demo
//
// Dates are worked out from today, so the ranking looks right on the day.
// Each case is created the way a family would create it (an anonymous session,
// confirmed details), so it goes through the same database rules as real data.
//
// To remove everything this made: run supabase/cleanup-demo-data.sql in the
// Supabase SQL Editor. Running this script twice adds the cases twice.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const get = (k) => new RegExp(`^${k}=(.*)$`, "m").exec(env)?.[1]?.trim();
const URL_ = get("NEXT_PUBLIC_SUPABASE_URL");
const KEY = get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
if (!URL_ || !KEY) throw new Error("Supabase settings not found in .env.local");

const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date()) + "T00:00:00Z");
const daysAgo = (n) => new Date(today.getTime() - n * 86_400_000).toISOString().slice(0, 10);

// What each case is meant to show. Phone numbers are invented (not real people).
const CASES = [
  { name: "Nasreen Bibi", station: "تھانہ سٹی، فیصل آباد", sections: ["379 PPC", "411 PPC"], arrested: daysAgo(130), custody: true, sex: "female", age: 38, sick: false, lawyer: false, bail: "granted_surety_unpaid", note: "bail granted, surety unpaid", relation: "Son or daughter", name2: "Adeel", phone: "923000000001" },
  { name: "Imran Shah", station: "تھانہ صدر، ملتان", sections: ["147 PPC", "427 PPC"], arrested: daysAgo(95), custody: true, sex: "male", age: 24, sick: false, lawyer: false, bail: "none", note: "bailable offences, still held", relation: "Mother", name2: "Zubaida", phone: "923000000002" },
  { name: "Abdul Rehman", station: "تھانہ کوتوالی، لاہور", sections: ["380 PPC"], arrested: daysAgo(480), custody: true, sex: "male", age: 41, sick: false, lawyer: null, bail: "none", note: "held past the statutory limit", relation: "Wife or husband", name2: "Saira", phone: "923000000003" },
  { name: "Shazia Parveen", station: "تھانہ گلشن، کراچی", sections: ["302 PPC", "34 PPC"], arrested: daysAgo(150), custody: true, sex: "female", age: 45, sick: true, lawyer: false, bail: "none", note: "serious offence, concession may apply", relation: "Brother or sister", name2: "Nadeem", phone: "923000000004" },
  { name: "Bilal Ahmed", station: "تھانہ مغل پورہ، لاہور", sections: ["392 PPC"], arrested: daysAgo(70), custody: true, sex: "male", age: 15, sick: false, lawyer: false, bail: "none", note: "under 16, concession may apply", relation: "Father", name2: "Ahmed Khan", phone: "923000000005" },
  { name: "Tariq Mehmood", station: "تھانہ سول لائنز، گوجرانوالہ", sections: ["324 PPC", "34 PPC"], arrested: daysAgo(210), custody: true, sex: "male", age: 29, sick: false, lawyer: true, bail: "none", note: "serious offence, has a lawyer", relation: "Friend", name2: "Usman", phone: "923000000006" },
  { name: "Kamran Hussain", station: "تھانہ ماڈل ٹاؤن، لاہور", sections: ["379 PPC"], arrested: daysAgo(55), custody: true, sex: "male", age: 33, sick: null, lawyer: null, bail: null, note: "non-bailable, ordinary; some facts unknown", relation: "Brother or sister", name2: "Farah", phone: "923000000007" },
  { name: "Rashid Ali", station: null, sections: ["489-F PPC"], arrested: null, custody: null, sex: null, age: null, sick: null, lawyer: null, bail: null, note: "needs information (section not in our list)", relation: "Volunteer or NGO worker", name2: "Volunteer", phone: "923000000008" },
];

console.log("Adding fictional demo cases…\n");
const rows = [];
for (const c of CASES) {
  const sb = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { error: authError } = await sb.auth.signInAnonymously();
  if (authError) throw new Error(`anonymous sign-in failed: ${authError.message}`);

  const sources = Object.fromEntries(
    [["sections", c.sections], ["police_station", c.station], ["arrest_date", c.arrested], ["in_custody", c.custody], ["sex", c.sex], ["age", c.age], ["sick_or_infirm", c.sick], ["has_lawyer", c.lawyer], ["bail_status", c.bail]]
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k]) => [k, "family"]),
  );
  const now = new Date().toISOString();
  const { data: made, error } = await sb
    .from("cases")
    .insert({
      person_name: c.name,
      police_station: c.station,
      sections: c.sections,
      arrest_date: c.arrested,
      in_custody: c.custody,
      trial_concluded: c.custody === null ? null : false,
      sex: c.sex,
      age: c.age,
      sick_or_infirm: c.sick,
      has_lawyer: c.lawyer,
      bail_status: c.bail,
      fact_sources: sources,
      consent_at: now,
      consent_version: "demo-seed",
    })
    .select("id, tracking_code")
    .single();
  if (error) throw new Error(`${c.name}: ${error.message}`);

  const { error: contactError } = await sb.from("case_contacts").insert({
    case_id: made.id,
    contact_name: "Demo family",
    relationship: c.relation,
    phone: c.phone,
    preferred_channel: "either",
    contact_language: "ur",
  });
  if (contactError) throw new Error(`${c.name} contact: ${contactError.message}`);

  // A family confirms their details before a lawyer sees the case.
  const { error: confirmError } = await sb.from("cases").update({ status: "confirmed" }).eq("id", made.id);
  if (confirmError) throw new Error(`${c.name} confirm: ${confirmError.message}`);

  rows.push([c.name, made.tracking_code, "0" + c.phone.slice(2), c.note]);
  console.log(`  ok  ${c.name.padEnd(16)} ${made.tracking_code}  ${c.note}`);
}

console.log("\nTo show the family side, open /track with any code above and its phone number:");
for (const [name, code, phone] of rows) console.log(`  ${code}   ${phone}   (${name})`);
console.log("\nTo remove these later: run supabase/cleanup-demo-data.sql in the Supabase SQL Editor.");
