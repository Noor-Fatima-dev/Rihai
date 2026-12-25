// FIR extraction: the prompt, the response schema and a strict parser.
//
// Gemini output is only a suggestion. It is validated here, shown to a person
// to confirm, and never read by the assessment directly.

export interface ReadField {
  found: boolean;
  /** Normalised value (Urdu digits as ASCII). Empty when not found. */
  value: string;
  /** Exactly as written on the FIR. */
  textAsWritten: string;
}

export interface ExtractedFir {
  firNumber: ReadField;
  firDate: ReadField;
  policeStation: ReadField;
  district: ReadField;
  complainantName: ReadField;
  /** Sections exactly as written, e.g. "337H2", "298-C PPC". */
  sections: string[];
  accusedNames: string[];
}

export const EXTRACTION_PROMPT =
  "This is a Pakistani police First Information Report (FIR), possibly a low-quality scan of Urdu text. " +
  "Extract the fields into JSON. Rules: copy only what is actually written; never infer or guess; " +
  "if a field is not visible or not legible set found=false and leave value empty. " +
  "'text_as_written' is the exact text as it appears. " +
  "'fir_number' is the FIR number of this report, not a printed form or serial number. " +
  "'fir_date' is the date the FIR was registered, not a later date near a signature. " +
  "'sections' lists offence sections exactly as written (for example '337H2' or '302/34 PPC'), with the Act only if it is written. " +
  "'accused_names' lists the accused persons named in the report, as written. " +
  "Write Urdu digits as ASCII digits in 'value'.";

const field = {
  type: "OBJECT",
  properties: {
    found: { type: "BOOLEAN" },
    value: { type: "STRING" },
    text_as_written: { type: "STRING" },
  },
  required: ["found"],
};

export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    fir_number: field,
    fir_date: field,
    police_station: field,
    district: field,
    complainant_name: field,
    sections: { type: "ARRAY", items: { type: "STRING" } },
    accused_names: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["fir_number", "fir_date", "police_station", "sections"],
};

const MAX_TEXT = 200;
const MAX_ITEMS = 20;

const clip = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, MAX_TEXT) : "");

function readField(raw: unknown): ReadField {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const value = clip(r.value);
  const textAsWritten = clip(r.text_as_written);
  // Only "found" when the model said so AND gave something to show.
  const found = r.found === true && (value !== "" || textAsWritten !== "");
  return found ? { found, value, textAsWritten } : { found: false, value: "", textAsWritten: "" };
}

function list(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(clip).filter(Boolean).slice(0, MAX_ITEMS);
}

/** Parse model text into an ExtractedFir. Throws if it is not usable JSON. */
export function parseExtraction(text: string): ExtractedFir {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The model did not return valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("The model returned an unexpected shape.");
  }
  const d = data as Record<string, unknown>;
  return {
    firNumber: readField(d.fir_number),
    firDate: readField(d.fir_date),
    policeStation: readField(d.police_station),
    district: readField(d.district),
    complainantName: readField(d.complainant_name),
    sections: list(d.sections),
    accusedNames: list(d.accused_names),
  };
}
