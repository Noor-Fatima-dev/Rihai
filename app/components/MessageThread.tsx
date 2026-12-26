"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import type { MessageRow } from "@/lib/cases.ts";
import { formatDateTime } from "@/lib/format.ts";
import { useT } from "@/app/components/I18n";
import { Button, Card, Notice, inputClass } from "@/app/components/ui";

interface Props {
  caseId: string;
  messages: MessageRow[];
  /** True when the signed-in person is the family side. */
  asFamily: boolean;
  /** Messaging opens once a lawyer has taken the case. */
  enabled: boolean;
  /** Render cleanly inside a dedicated full-tab chat container without an outer Card border. */
  bare?: boolean;
}

export default function MessageThread({ caseId, messages, asFamily, enabled, bare = false }: Props) {
  const router = useRouter();
  const t = useT();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    const { error: err } = await createClient()
      .from("messages")
      .insert({ case_id: caseId, from_family: asFamily, body: text });
    if (err) {
      setError(`Could not send: ${err.message}`);
    } else {
      setBody("");
      router.refresh();
    }
    setBusy(false);
  }

  const content = (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">{t("msg.title")}</h2>
        {enabled && (
          <button
            type="button"
            className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-brand transition hover:bg-brand-soft active:scale-[0.97]"
            onClick={() => router.refresh()}
          >
            {t("msg.refresh")}
          </button>
        )}
      </div>

      {!enabled ? (
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-line bg-stone-50/80 px-5 py-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted">{t("msg.closed")}</p>
        </div>
      ) : (
        <>
          <ul className={`mt-4 flex flex-col gap-2.5 overflow-y-auto ${bare ? "min-h-[260px] max-h-[52vh] pb-1" : "max-h-96"}`}>
            {messages.length === 0 && (
              <li className="rounded-2xl bg-stone-50 px-4 py-6 text-center text-sm text-muted">{t("msg.none")}</li>
            )}
            {messages.map((m) => {
              const mine = m.from_family === asFamily;
              return (
                <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-[20px] px-4 py-2.5 text-[15px] leading-relaxed shadow-xs ${
                      mine
                        ? "rounded-ee-md bg-brand text-white"
                        : "rounded-es-md border border-line/70 bg-white text-foreground"
                    }`}
                  >
                    <p className="whitespace-pre-wrap" dir="auto">{m.body}</p>
                    <p className={`mt-1 text-[11px] ${mine ? "text-white/75" : "text-muted"}`}>
                      {m.from_family ? t("msg.family") : t("msg.lawyer")} · {formatDateTime(m.created_at)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <form onSubmit={send} className="mt-4 flex flex-col gap-2.5 border-t border-line/60 pt-3">
            <div className="flex items-end gap-2">
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={1}
                maxLength={2000}
                dir="auto"
                placeholder={t("msg.placeholder")}
                className={`${inputClass} min-h-[46px] max-h-32 resize-none rounded-3xl py-2.5`}
              />
              <Button
                type="submit"
                disabled={busy || body.trim() === ""}
                className="!shrink-0 !rounded-full !px-5 !py-2.5 !text-sm"
              >
                {busy ? t("msg.sending") : t("msg.send")}
              </Button>
            </div>
            {error && <Notice tone="red">{error}</Notice>}
          </form>
        </>
      )}
    </>
  );

  return bare ? <div>{content}</div> : <Card>{content}</Card>;
}
