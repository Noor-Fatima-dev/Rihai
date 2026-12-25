"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import type { MessageRow } from "@/lib/cases.ts";
import { Button, Card, Notice, inputClass } from "@/app/components/ui";

interface Props {
  caseId: string;
  messages: MessageRow[];
  /** True when the signed-in person is the family side. */
  asFamily: boolean;
  /** Messaging opens once a lawyer has taken the case. */
  enabled: boolean;
}

export default function MessageThread({ caseId, messages, asFamily, enabled }: Props) {
  const router = useRouter();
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

  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Messages</h2>
        {enabled && (
          <button className="text-sm text-brand underline" onClick={() => router.refresh()}>
            Refresh
          </button>
        )}
      </div>

      {!enabled ? (
        <p className="mt-2 text-sm text-muted">Messages open once a lawyer has taken the case.</p>
      ) : (
        <>
          <ul className="mt-3 flex max-h-96 flex-col gap-2 overflow-y-auto">
            {messages.length === 0 && <li className="text-sm text-muted">No messages yet.</li>}
            {messages.map((m) => {
              const mine = m.from_family === asFamily;
              return (
                <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${mine ? "bg-brand-soft" : "border border-line bg-white"}`}>
                    <p className="whitespace-pre-wrap" dir="auto">{m.body}</p>
                    <p className="mt-1 text-xs text-muted">
                      {m.from_family ? "Family" : "Lawyer"} · {new Date(m.created_at).toLocaleString("en-GB")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <form onSubmit={send} className="mt-3 flex flex-col gap-2">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              maxLength={2000}
              dir="auto"
              placeholder="Write a message…"
              className={inputClass}
            />
            {error && <Notice tone="red">{error}</Notice>}
            <Button type="submit" disabled={busy || body.trim() === ""} className="self-start">
              {busy ? "Sending…" : "Send"}
            </Button>
          </form>
        </>
      )}
    </Card>
  );
}
