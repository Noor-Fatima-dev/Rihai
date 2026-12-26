import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateJson, geminiModel } from "@/lib/gemini";
import {
  EXTRACTION_PROMPT,
  PROMPT_VERSION,
  RESPONSE_SCHEMA,
  mergeReadings,
  parseReading,
  type ExtractionResult,
  type FirReading,
} from "@/lib/extraction";
import { assessCase } from "@/lib/assessment/index.ts";
import { toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { askableQuestions, toStoredValue, type InterviewQuestion } from "@/lib/interview.ts";
import { translate, type Key } from "@/lib/i18n/strings.ts";
import {
  VOICE_SCHEMA,
  buildVoicePrompt,
  interpretAnswer,
  parseVoiceReply,
  transcriptAgrees,
  type VoiceQuestion,
} from "@/lib/voice.ts";
import {
  downloadMetaMedia,
  normaliseWhatsappPhone,
  parseTextChoice,
  sendMetaAudio,
  sendMetaButtons,
  sendMetaText,
  verifyMetaSignature,
} from "@/lib/whatsapp.ts";

export const maxDuration = 60;

interface SessionRow {
  phone: string;
  owner_user_id: string | null;
  case_id: string | null;
  stage: "consent" | "fir" | "questions" | "done";
  question_id: string | null;
  last_message_sid: string | null;
}

interface MetaMessage {
  id: string;
  from: string;
  type: string;
  text?: { body?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
  };
  image?: { id: string; mime_type?: string };
  document?: { id: string; mime_type?: string };
  audio?: { id: string; mime_type?: string };
}

interface MetaWebhookBody {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: MetaMessage[];
      };
    }[];
  }[];
}

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function ensureOwnerUser(supabase: SupabaseClient, phone: string, name: string): Promise<string> {
  const email = `wa-${phone}@whatsapp.rihai.local`;
  const { data: created, error } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: name || "WhatsApp family" },
  });
  if (!error && created.user) return created.user.id;

  const { data: list } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  const existing = list?.users.find((u) => u.email === email);
  if (existing) return existing.id;
  throw new Error(error?.message || "Could not create WhatsApp user profile");
}

async function sendQuestion(to: string, q: InterviewQuestion, prefix = ""): Promise<void> {
  await sendMetaAudio(to, q.labelKey);
  const label = `${prefix}${translate("ur", q.labelKey)}`;

  if (q.kind === "tri") {
    await sendMetaButtons(to, `${label}\n\nآواز میں جواب بھیجیں یا بٹن دبائیں:`, [
      { id: "btn_yes", title: "ہاں" },
      { id: "btn_no", title: "نہیں" },
      { id: "btn_dk", title: "معلوم نہیں" },
    ]);
    return;
  }

  if (q.kind === "choice" && q.options) {
    if (q.options.length <= 2) {
      await sendMetaButtons(to, `${label}\n\nآواز میں جواب بھیجیں یا بٹن دبائیں:`, [
        ...q.options.map((o) => ({ id: `opt_${o.value}`, title: translate("ur", o.labelKey) })),
        { id: "btn_dk", title: "معلوم نہیں" },
      ]);
      return;
    }
    const opts = q.options.map((o, i) => `${i + 1}️⃣ ${translate("ur", o.labelKey)}`).join("\n");
    await sendMetaText(to, `${label}\n\n${opts}\n${q.options.length + 1}️⃣ معلوم نہیں\n\nآواز میں جواب بھیجیں یا نمبر لکھیں۔`);
    return;
  }

  if (q.kind === "date") {
    const hint = q.hintKey ? `\n${translate("ur", q.hintKey)}` : "";
    await sendMetaText(to, `${label}${hint}\n\nمثال: 2026-10-05 یا آواز میں بولیں۔ معلوم نہ ہو تو «معلوم نہیں» لکھیں۔`);
    return;
  }

  await sendMetaText(to, `${label}\n\nنمبر لکھیں یا آواز میں بولیں۔ معلوم نہ ہو تو «معلوم نہیں» لکھیں۔`);
}

function parseAnswerText(q: InterviewQuestion, body: string): { ok: true; raw: string } | { ok: false } {
  const trimmed = body.trim();
  if (!trimmed) return { ok: false };
  const lower = trimmed.toLowerCase();
  if (["معلوم نہیں", "پتا نہیں", "پتہ نہیں", "dont know", "don't know", "skip", "?", "btn_dk"].includes(lower)) {
    return { ok: true, raw: "" };
  }
  if (q.kind === "tri") {
    const choice = parseTextChoice(trimmed);
    if (choice === "yes" || choice === "no") return { ok: true, raw: choice };
    if (choice === "dont_know") return { ok: true, raw: "" };
    return { ok: false };
  }
  if (q.kind === "choice" && q.options) {
    if (trimmed.startsWith("opt_")) {
      const val = trimmed.slice(4);
      if (q.options.some((o) => o.value === val)) return { ok: true, raw: val };
    }
    const n = Number(trimmed);
    if (Number.isInteger(n) && n >= 1 && n <= q.options.length) {
      return { ok: true, raw: q.options[n - 1].value };
    }
    if (n === q.options.length + 1) return { ok: true, raw: "" };
    return { ok: false };
  }
  if (q.kind === "number") {
    const digits = trimmed.replace(/[^\d]/g, "");
    if (!digits) return { ok: false };
    const n = Number(digits);
    return Number.isInteger(n) && n >= 0 && n <= 120 ? { ok: true, raw: String(n) } : { ok: false };
  }
  if (q.kind === "date") {
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? { ok: true, raw: trimmed } : { ok: false };
  }
  return { ok: false };
}

async function finishCaseSummary(supabase: SupabaseClient, to: string, row: CaseRow): Promise<void> {
  const assessment = assessCase(toCaseFacts(row), todayInPakistan());
  const unrecognised = assessment.category === "NEEDS_INFORMATION" && assessment.unknownSections.length > 0;
  const explainKey = (unrecognised ? "sum.unrecognised" : `explain.${assessment.category}`) as Key;
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const link = base ? `\n\nویب لنک: ${base}/track` : "";
  const days = assessment.daysInCustody !== null ? `\n${translate("ur", "sum.daysHeld", { n: assessment.daysInCustody })}` : "";

  await supabase.from("cases").update({ status: "confirmed" }).eq("id", row.id);
  await sendMetaAudio(to, explainKey);
  await sendMetaText(
    to,
    `شکریہ! آپ کا کیس محفوظ ہو گیا ہے۔\n\n` +
      `کیس کوڈ: ${row.tracking_code}\n\n` +
      `${translate("ur", explainKey)}${days}\n\n` +
      `${translate("ur", "sum.notDecision")}${link}\n\n` +
      `نیا کیس شروع کرنے کے لیے «نیا» لکھیں۔`,
  );
}

async function nextQuestionOrFinish(supabase: SupabaseClient, phone: string, row: CaseRow, prefix = ""): Promise<void> {
  const assessment = assessCase(toCaseFacts(row), todayInPakistan());
  const remaining = askableQuestions(assessment.missing, row.fact_sources ?? {});
  if (remaining.length === 0) {
    await supabase
      .from("whatsapp_sessions")
      .update({ stage: "done", question_id: null, updated_at: new Date().toISOString() })
      .eq("phone", phone);
    if (prefix) await sendMetaText(phone, prefix.trim());
    await finishCaseSummary(supabase, phone, row);
    return;
  }
  const next = remaining[0];
  await supabase
    .from("whatsapp_sessions")
    .update({ stage: "questions", question_id: next.id, updated_at: new Date().toISOString() })
    .eq("phone", phone);
  await sendQuestion(phone, next, prefix);
}

async function runFirExtraction(
  supabase: SupabaseClient,
  docId: string,
  caseId: string,
  personName: string,
  bytes: Buffer,
  mimeType: string,
): Promise<void> {
  const started = performance.now();
  const base64 = bytes.toString("base64");
  const text = await generateJson({ prompt: EXTRACTION_PROMPT, schema: RESPONSE_SCHEMA, mimeType, base64, temperature: 0 });
  const parsed = parseReading(text, personName);
  const merged = mergeReadings(parsed.reading as FirReading, null);
  const result: ExtractionResult = {
    version: 2,
    ...merged,
    trace: {
      model: geminiModel(),
      promptVersion: PROMPT_VERSION,
      passesRequested: 1,
      passesSucceeded: 1,
      durationMs: Math.round(performance.now() - started),
      summaryRejected: parsed.summaryRejected,
    },
  };

  await supabase
    .from("documents")
    .update({
      extracted: result,
      extraction_status: "done",
      extraction_model: result.trace.model,
      extracted_at: new Date().toISOString(),
    })
    .eq("id", docId);

  const policeStation = merged.fir.policeStation.found && merged.fir.policeStation.value ? merged.fir.policeStation.value : null;
  const sections = merged.fir.sections ?? [];
  await supabase
    .from("cases")
    .update({
      police_station: policeStation,
      sections,
      fact_sources: {
        ...(policeStation ? { police_station: "fir" } : {}),
        ...(sections.length > 0 ? { sections: "fir" } : {}),
      },
    })
    .eq("id", caseId);
}

async function sendConsentPrompt(to: string): Promise<void> {
  await sendMetaAudio(to, "new.intro");
  await sendMetaButtons(
    to,
    "السلام علیکم! یہ رہائی (Rihai) کی قانونی امداد سروس ہے۔\n\n" +
      "کیا آپ اجازت دیتے ہیں کہ ہم آپ کی بھیجی ہوئی ایف آئی آر اور تفصیلات محفوظ کریں اور پڑھنے کے لیے گوگل جیمنائی کو بھیجیں؟\n" +
      "(ٹیسٹ ورژن میں صرف نمونے کی ایف آئی آر بھیجیں۔)",
    [
      { id: "btn_yes", title: "ہاں، متفق ہوں" },
      { id: "btn_no", title: "نہیں" },
    ],
  );
}

/** Meta WhatsApp Cloud API webhook verification handshake. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === process.env.META_VERIFY_TOKEN && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Meta WhatsApp Cloud API incoming message handler. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const appSecret = process.env.META_APP_SECRET;
  if (appSecret && !verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("Invalid signature", { status: 403 });
  }

  let payload: MetaWebhookBody;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookBody;
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const value = payload.entry?.[0]?.changes?.[0]?.value;
  const msg = value?.messages?.[0];
  // Ignore delivery/read status callbacks so Meta stops retrying.
  if (!msg) return new Response("OK", { status: 200 });

  const phone = normaliseWhatsappPhone(msg.from ?? "");
  const profileName = (value?.contacts?.[0]?.profile?.name ?? "").trim();
  const textInput = (
    msg.text?.body ??
    msg.interactive?.button_reply?.id ??
    msg.interactive?.list_reply?.id ??
    ""
  ).trim();

  if (!phone) return new Response("OK", { status: 200 });

  const supabase = adminClient();

  try {
    const { data: existing } = await supabase
      .from("whatsapp_sessions")
      .select("*")
      .eq("phone", phone)
      .maybeSingle<SessionRow>();

    if (existing && msg.id && existing.last_message_sid === msg.id) {
      return new Response("OK", { status: 200 });
    }

    if (existing) {
      await supabase
        .from("whatsapp_sessions")
        .update({ last_message_sid: msg.id, updated_at: new Date().toISOString() })
        .eq("phone", phone);
    } else {
      await supabase.from("whatsapp_sessions").insert({
        phone,
        stage: "consent",
        last_message_sid: msg.id,
      });
    }

    const session: SessionRow = existing ?? {
      phone,
      owner_user_id: null,
      case_id: null,
      stage: "consent",
      question_id: null,
      last_message_sid: msg.id,
    };

    if (["نیا", "new", "restart", "reset"].includes(textInput.toLowerCase())) {
      await supabase
        .from("whatsapp_sessions")
        .update({ stage: "consent", case_id: null, question_id: null, updated_at: new Date().toISOString() })
        .eq("phone", phone);
      await sendConsentPrompt(phone);
      return new Response("OK", { status: 200 });
    }

    // ---------- STAGE 1: CONSENT ----------
    if (session.stage === "consent") {
      if (parseTextChoice(textInput) !== "yes") {
        await sendConsentPrompt(phone);
        return new Response("OK", { status: 200 });
      }
      const ownerId = session.owner_user_id ?? (await ensureOwnerUser(supabase, phone, profileName));
      await supabase
        .from("whatsapp_sessions")
        .update({ owner_user_id: ownerId, stage: "fir", updated_at: new Date().toISOString() })
        .eq("phone", phone);
      await sendMetaText(
        phone,
        "شکریہ! اب براہِ کرم:\n\nایف آئی آر کی ایک صاف تصویر بھیجیں (روشنی میں، سیدھی رکھ کر)۔\n\nاگر تصویر نہیں ہے تو «چھوڑیں» لکھیں۔",
      );
      return new Response("OK", { status: 200 });
    }

    // ---------- STAGE 2: FIR PHOTO ----------
    if (session.stage === "fir") {
      const skipping = ["چھوڑیں", "skip", "no", "نہیں", "btn_no"].includes(textInput.toLowerCase());
      const incomingDoc = msg.type === "image" ? msg.image : msg.type === "document" ? msg.document : undefined;

      if (!skipping && !incomingDoc) {
        await sendMetaText(
          phone,
          "براہِ کرم ایف آئی آر کی صاف تصویر (یا پی ڈی ایف) بھیجیں۔\n\nاگر ابھی تصویر نہیں ہے تو «چھوڑیں» لکھیں۔",
        );
        return new Response("OK", { status: 200 });
      }

      const ownerId = session.owner_user_id ?? (await ensureOwnerUser(supabase, phone, profileName));
      const now = new Date().toISOString();
      const { data: created, error: caseErr } = await supabase
        .from("cases")
        .insert({
          created_by: ownerId,
          person_name: profileName || "WhatsApp Case",
          consent_at: now,
          consent_ai_at: now,
          consent_version: "whatsapp-v1",
        })
        .select("*")
        .single<CaseRow>();
      if (caseErr || !created) throw new Error(caseErr?.message || "Could not create case");

      await supabase.from("case_contacts").insert({
        case_id: created.id,
        contact_name: profileName || "WhatsApp family",
        phone,
        preferred_channel: "whatsapp",
        contact_language: "ur",
      });

      let row: CaseRow = created;
      if (incomingDoc) {
        const { bytes, contentType } = await downloadMetaMedia(incomingDoc.id);
        if (bytes.length > MAX_MEDIA_BYTES) {
          await sendMetaText(phone, "فائل بہت بڑی ہے (زیادہ سے زیادہ 10 ایم بی)۔ براہِ کرم چھوٹی تصویر بھیجیں۔");
          return new Response("OK", { status: 200 });
        }
        const ext = EXT_BY_MIME[contentType] ?? "jpg";
        const storagePath = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("case-documents")
          .upload(storagePath, bytes, { contentType });
        if (upErr) throw new Error(upErr.message);

        const { data: doc, error: docErr } = await supabase
          .from("documents")
          .insert({
            case_id: created.id,
            created_by: ownerId,
            kind: "fir",
            storage_path: storagePath,
            extraction_status: "processing",
          })
          .select("id")
          .single();
        if (docErr || !doc) throw new Error(docErr?.message || "Could not save document");

        try {
          await runFirExtraction(supabase, doc.id, created.id, created.person_name, bytes, contentType);
        } catch (e) {
          await supabase
            .from("documents")
            .update({ extraction_status: "failed", extraction_error: e instanceof Error ? e.message : "Failed" })
            .eq("id", doc.id);
        }

        const { data: refreshed } = await supabase.from("cases").select("*").eq("id", created.id).single<CaseRow>();
        if (refreshed) row = refreshed;
      }

      await supabase
        .from("whatsapp_sessions")
        .update({ owner_user_id: ownerId, case_id: row.id, stage: "questions", updated_at: new Date().toISOString() })
        .eq("phone", phone);

      await nextQuestionOrFinish(supabase, phone, row);
      return new Response("OK", { status: 200 });
    }

    // ---------- STAGE 3: QUESTIONS (BUTTON, TEXT, OR VOICE NOTE) ----------
    if (session.stage === "questions" && session.case_id) {
      const { data: row } = await supabase.from("cases").select("*").eq("id", session.case_id).maybeSingle<CaseRow>();
      if (!row) {
        await supabase.from("whatsapp_sessions").update({ stage: "consent", case_id: null, question_id: null }).eq("phone", phone);
        await sendMetaText(phone, "کیس نہیں ملا۔ دوبارہ شروع کرنے کے لیے «نیا» لکھیں۔");
        return new Response("OK", { status: 200 });
      }

      const assessment = assessCase(toCaseFacts(row), todayInPakistan());
      const askable = askableQuestions(assessment.missing, row.fact_sources ?? {});
      const currentQ = askable.find((q) => q.id === session.question_id) ?? askable[0];
      if (!currentQ) {
        await nextQuestionOrFinish(supabase, phone, row);
        return new Response("OK", { status: 200 });
      }

      let rawValue: string | null = null;
      let transcriptNote = "";

      if (msg.type === "audio" && msg.audio?.id) {
        const { bytes, contentType } = await downloadMetaMedia(msg.audio.id);
        const vq: VoiceQuestion = {
          id: currentQ.id,
          kind: currentQ.kind,
          question: translate("en", currentQ.labelKey),
          options: currentQ.options?.map((o) => o.value),
        };
        const today = todayInPakistan();
        const text = await generateJson({
          prompt: buildVoicePrompt(vq, today),
          schema: VOICE_SCHEMA,
          mimeType: contentType,
          base64: bytes.toString("base64"),
          model: process.env.GEMINI_VOICE_MODEL || "gemini-3.5-flash-lite",
          thinkingLevel: null,
        });
        const reply = parseVoiceReply(text);
        const checked = interpretAnswer(vq, reply.answer, today);
        if (!checked.ok || !transcriptAgrees(vq, checked.value, reply.transcript)) {
          await sendQuestion(phone, currentQ, "آپ کی آواز واضح نہیں سمجھی جا سکی۔ دوبارہ کوشش کریں:\n\n");
          return new Response("OK", { status: 200 });
        }
        rawValue = checked.value;
        transcriptNote = reply.transcript ? `میں نے سنا: «${reply.transcript}»\n\n` : "";
      } else {
        const parsed = parseAnswerText(currentQ, textInput);
        if (!parsed.ok) {
          await sendQuestion(phone, currentQ, "براہِ کرم اس سوال کا جواب دیں:\n\n");
          return new Response("OK", { status: 200 });
        }
        rawValue = parsed.raw;
      }

      const stored = toStoredValue(currentQ, rawValue);
      const nextSources = { ...(row.fact_sources ?? {}) };
      const updatePayload: Record<string, unknown> = { fact_sources: nextSources };
      if (stored.answered && stored.value !== null) {
        updatePayload[currentQ.column] = stored.value;
        nextSources[currentQ.column] = "family";
      } else {
        updatePayload[currentQ.column] = null;
        nextSources[currentQ.column] = "unknown";
      }

      const { data: updated } = await supabase
        .from("cases")
        .update(updatePayload)
        .eq("id", row.id)
        .select("*")
        .single<CaseRow>();

      await nextQuestionOrFinish(supabase, phone, updated ?? row, transcriptNote);
      return new Response("OK", { status: 200 });
    }

    // ---------- STAGE 4: DONE / FORWARD MESSAGES TO LAWYER ----------
    if (session.case_id) {
      const { data: row } = await supabase
        .from("cases")
        .select("id, tracking_code, assigned_lawyer, created_by")
        .eq("id", session.case_id)
        .maybeSingle();
      if (row) {
        if (row.assigned_lawyer && textInput) {
          await supabase.from("messages").insert({
            case_id: row.id,
            sender_id: row.created_by,
            from_family: true,
            body: textInput.slice(0, 2000),
          });
          await sendMetaText(phone, "آپ کا پیغام وکیل کو بھیج دیا گیا ہے۔");
          return new Response("OK", { status: 200 });
        }
        await sendMetaAudio(phone, "sum.waiting.b");
        await sendMetaText(
          phone,
          `آپ کا کیس کوڈ: ${row.tracking_code}\n\n` +
            `ابھی کسی وکیل نے کیس نہیں لیا۔ جیسے ہی وکیل قبول کرے گا آپ یہاں پیغام بھیج سکیں گے۔\n\n` +
            `نیا کیس شروع کرنے کے لیے «نیا» لکھیں۔`,
        );
        return new Response("OK", { status: 200 });
      }
    }

    await sendConsentPrompt(phone);
    return new Response("OK", { status: 200 });
  } catch (e) {
    console.error("[whatsapp] error:", e);
    await sendMetaText(phone, "معذرت، ابھی سسٹم میں کچھ مسئلہ ہے — براہِ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔").catch(() => {});
    return new Response("OK", { status: 200 });
  }
}

