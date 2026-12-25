import "server-only";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const RETRY_STATUS = new Set([429, 500, 503]);

export function geminiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash";
}

/**
 * Send one file and a prompt to Gemini and return the JSON text it produced.
 * Retries a few times on "high demand" errors, which Gemini returns often.
 */
export async function generateJson(opts: {
  prompt: string;
  schema: object;
  /** The file to read. Leave both out for a text-only request. */
  mimeType?: string;
  base64?: string;
  /** Different values give independent readings of the same page. */
  temperature?: number;
  /** Use a different model than GEMINI_MODEL (for example a faster one for voice). */
  model?: string;
  /** Reasoning effort; null leaves it at the model's default. Defaults to "minimal". */
  thinkingLevel?: string | null;
}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set.");
  const model = opts.model ?? geminiModel();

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

  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000 * attempt));
    const res = await fetch(`${BASE}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body,
      signal: AbortSignal.timeout(100_000),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string") throw new Error("Gemini returned no text (the page may have been blocked).");
      return text;
    }
    lastError = `Gemini error ${res.status}`;
    if (!RETRY_STATUS.has(res.status)) break;
  }
  throw new Error(lastError || "Gemini request failed.");
}
