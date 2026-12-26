import "server-only";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Each Gemini model has its own free-tier quota, and models are retired over
// time, so one model is a single point of failure. Every request walks a short
// list: the first model that has quota and answers is used.
//
// Models were chosen by reading a sample FIR on each: the Flash models read it
// correctly; the Flash-Lite models got the date wrong, so they are used only
// for short voice answers, never for reading a FIR.
const REASONING_MODELS = ["gemini-3.5-flash", "gemini-3.7-flash", "gemini-3.8-flash", "gemini-3-flash-preview"];
const VOICE_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

const unique = (list: (string | undefined)[]) => [...new Set(list.filter((m): m is string => !!m && m.trim() !== ""))];

/** Models for reading documents and writing text: GEMINI_MODEL first, then GEMINI_MODEL_FALLBACKS, then the defaults. */
export function reasoningModels(): string[] {
  const fallbacks = (process.env.GEMINI_MODEL_FALLBACKS ?? "").split(",").map((m) => m.trim());
  return unique([process.env.GEMINI_MODEL, ...fallbacks, ...REASONING_MODELS]);
}

/** Models for understanding short spoken answers. */
export function voiceModels(): string[] {
  return unique([process.env.GEMINI_VOICE_MODEL, ...VOICE_MODELS]);
}

/** The model tried first. */
export function geminiModel(): string {
  return reasoningModels()[0];
}

/** An error whose message is safe to show to a person. */
export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function friendly(status: number): string {
  if (status === 429) return "The AI service has reached its usage limit for now. Please try again later, or enter the details yourself.";
  if (status === 500 || status === 503) return "The AI service is busy right now. Please try again in a minute.";
  if (status === 404) return "The AI models are not available right now. Please enter the details yourself.";
  if (status === 401 || status === 403) return "The AI service rejected our access key. Please tell the Rihai team.";
  return `The AI service returned an error (${status}). Please try again.`;
}

export interface JsonRequest {
  prompt: string;
  schema: object;
  /** The file to read. Leave both out for a text-only request. */
  mimeType?: string;
  base64?: string;
  /** Different values give independent readings of the same page. */
  temperature?: number;
  /** Models to try, in order. Defaults to reasoningModels(). */
  models?: string[];
  /** One preferred model, tried first; the rest of the list is the fallback. Kept for older callers. */
  model?: string;
  /** Reasoning effort; null leaves it at the model's default. Defaults to "minimal". */
  thinkingLevel?: string | null;
}

/**
 * Send a prompt (and optionally a file) to Gemini and return the JSON text it
 * produced, with the model that answered.
 *
 * - Out of quota (429), retired (404) or refusing the request (400): try the next model at once.
 * - Busy (500/503): try the same model once more, then the next.
 * - A rejected key (401/403) would fail on every model, so stop straight away.
 */
export async function generateJsonDetailed(opts: JsonRequest): Promise<{ text: string; model: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("The AI service is not set up (no access key).", 0);

  const body = JSON.stringify({
    contents: [
      { parts: [{ text: opts.prompt }, ...(opts.mimeType && opts.base64 ? [{ inline_data: { mime_type: opts.mimeType, data: opts.base64 } }] : [])] },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: opts.schema,
      temperature: opts.temperature ?? 0,
      ...(opts.thinkingLevel === null ? {} : { thinkingConfig: { thinkingLevel: opts.thinkingLevel ?? "minimal" } }),
    },
  });

  let lastStatus = 0;
  const chain = unique([opts.model, ...(opts.models ?? reasoningModels())]);
  for (const model of chain) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res: Response;
      try {
        res = await fetch(`${BASE}/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body,
          signal: AbortSignal.timeout(100_000),
        });
      } catch {
        lastStatus = 503; // a timeout or a dropped connection: treat like "busy"
        if (attempt === 0) continue;
        break;
      }
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === "string") return { text, model };
        lastStatus = 502; // no text: the page may have been blocked; another model may answer
        break;
      }
      lastStatus = res.status;
      if (res.status === 401 || res.status === 403) throw new GeminiError(friendly(res.status), res.status);
      if ((res.status === 500 || res.status === 503) && attempt === 0) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      break;
    }
  }
  throw new GeminiError(friendly(lastStatus), lastStatus);
}

/** As generateJsonDetailed, returning only the text. */
export async function generateJson(opts: JsonRequest): Promise<string> {
  return (await generateJsonDetailed(opts)).text;
}
