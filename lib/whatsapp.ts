import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v21.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

export interface ReplyButton {
  id: string;
  /** WhatsApp allows at most 20 characters on a reply button title. */
  title: string;
}

/** Keep digits only, e.g. "+92 300 1234567" -> "923001234567". */
export function normaliseWhatsappPhone(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

/** Verify Meta's X-Hub-Signature-256 header against the raw request body. */
export function verifyMetaSignature(rawBody: string, signatureHeader: string | null, appSecret: string): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(Buffer.from(rawBody, "utf-8")).digest("hex");
  const a = Buffer.from(expected, "utf-8");
  const b = Buffer.from(signatureHeader, "utf-8");
  return a.length === b.length && timingSafeEqual(a, b);
}

let cachedIndex: Record<string, string> | null = null;

function loadAudioIndex(): Record<string, string> {
  if (cachedIndex) return cachedIndex;
  try {
    const raw = readFileSync(join(process.cwd(), "public", "audio", "ur", "index.json"), "utf-8");
    cachedIndex = JSON.parse(raw) as Record<string, string>;
  } catch {
    cachedIndex = {};
  }
  return cachedIndex;
}

/** Public HTTPS URL for a pre-recorded Urdu audio clip, if NEXT_PUBLIC_SITE_URL is set. */
export function urduAudioUrl(key: string): string | null {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (!base || !base.startsWith("https://")) return null;
  const file = loadAudioIndex()[key];
  return file ? `${base}/audio/ur/${file}` : null;
}

async function metaPost(phoneNumberId: string, token: string, payload: object): Promise<void> {
  const res = await fetch(`${GRAPH_BASE}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Meta send error ${res.status}: ${text.slice(0, 300)}`);
  }
}

export async function sendMetaText(to: string, body: string): Promise<void> {
  const phoneId = process.env.META_PHONE_NUMBER_ID;
  const token = process.env.META_ACCESS_TOKEN;
  if (!phoneId || !token) throw new Error("Missing META_PHONE_NUMBER_ID or META_ACCESS_TOKEN");
  await metaPost(phoneId, token, { to, type: "text", text: { body: body.slice(0, 4096) } });
}

/** Send up to 3 native WhatsApp interactive reply buttons (titles max 20 chars). */
export async function sendMetaButtons(to: string, body: string, buttons: ReplyButton[]): Promise<void> {
  const phoneId = process.env.META_PHONE_NUMBER_ID;
  const token = process.env.META_ACCESS_TOKEN;
  if (!phoneId || !token) throw new Error("Missing META_PHONE_NUMBER_ID or META_ACCESS_TOKEN");
  const safe = buttons.slice(0, 3).map((b) => ({
    type: "reply",
    reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) },
  }));
  await metaPost(phoneId, token, {
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: body.slice(0, 1024) },
      action: { buttons: safe },
    },
  });
}

/** Send a pre-recorded Urdu audio clip by public HTTPS link (fails silently so text still arrives). */
export async function sendMetaAudio(to: string, key: string): Promise<void> {
  const url = urduAudioUrl(key);
  const phoneId = process.env.META_PHONE_NUMBER_ID;
  const token = process.env.META_ACCESS_TOKEN;
  if (!url || !phoneId || !token) return;
  try {
    await metaPost(phoneId, token, { to, type: "audio", audio: { link: url } });
  } catch (e) {
    console.warn("[whatsapp] could not send audio:", e instanceof Error ? e.message : e);
  }
}

/** Two-step Meta Cloud API media download: look up signed URL, then fetch bytes. */
export async function downloadMetaMedia(mediaId: string): Promise<{ bytes: Buffer; contentType: string }> {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error("Missing META_ACCESS_TOKEN");
  const metaRes = await fetch(`${GRAPH_BASE}/${mediaId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!metaRes.ok) throw new Error(`Could not fetch media URL (${metaRes.status})`);
  const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
  if (!meta.url) throw new Error("Meta returned no media URL");

  const dlRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!dlRes.ok) throw new Error(`Could not download media (${dlRes.status})`);
  const bytes = Buffer.from(await dlRes.arrayBuffer());
  const contentType = meta.mime_type?.split(";")[0]?.trim() || dlRes.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream";
  return { bytes, contentType };
}

/** Match simple yes/no/don't-know replies in Urdu, Roman Urdu, or English. */
export function parseTextChoice(raw: string): "yes" | "no" | "dont_know" | null {
  const s = raw.trim().toLowerCase();
  if (["1", "yes", "y", "haan", "han", "ji", "ہاں", "جی", "جی ہاں", "متفق", "btn_yes"].includes(s)) return "yes";
  if (["2", "no", "n", "nahi", "nahin", "نہیں", "نہی", "btn_no"].includes(s)) return "no";
  if (["3", "?", "skip", "dont know", "don't know", "pata nahi", "معلوم نہیں", "پتا نہیں", "پتہ نہیں", "btn_dk"].includes(s)) {
    return "dont_know";
  }
  return null;
}

