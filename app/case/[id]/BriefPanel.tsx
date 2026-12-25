"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { formatDateTime } from "@/lib/format.ts";
import { Badge, Button, Card, Notice } from "@/app/components/ui";

export interface DraftRow {
  id: string;
  content: string;
  source: "template" | "ai_assisted";
  grounding: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

/**
 * The case brief: generate a draft, read and edit it, then approve it.
 * Editing withdraws any approval (the database does this too), so an approved
 * brief is always exactly the text the lawyer read.
 */
export default function BriefPanel({ caseId, lawyerId, draft }: { caseId: string; lawyerId: string; draft: DraftRow | null }) {
  const router = useRouter();
  const [text, setText] = useState(draft?.content ?? "");
  const [busy, setBusy] = useState<"generate" | "save" | "approve" | null>(null);
  const [message, setMessage] = useState<{ tone: "red" | "blue"; text: string } | null>(null);

  const saved = draft !== null && text === draft.content;
  const approved = draft?.approved_at != null;

  async function generate() {
    if (draft && !saved && !window.confirm("Generating a new brief replaces what you see here, including your edits. Continue?")) return;
    setBusy("generate");
    setMessage(null);
    const res = await fetch("/api/brief", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caseId }) });
    const body = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMessage({ tone: "red", text: body.error ?? "Could not generate the brief." });
    setText(body.draft.content);
    router.refresh();
  }

  async function save() {
    if (!draft) return;
    setBusy("save");
    setMessage(null);
    const { data, error } = await createClient().from("drafts").update({ content: text }).eq("id", draft.id).select("id");
    setBusy(null);
    if (error || !data?.length) return setMessage({ tone: "red", text: error?.message ?? "Could not save." });
    setMessage({ tone: "blue", text: "Saved. Any earlier approval was withdrawn." });
    router.refresh();
  }

  async function approve() {
    if (!draft || !saved) return;
    if (!window.confirm("Approve this brief? You are confirming you have read it and checked it against the FIR.")) return;
    setBusy("approve");
    setMessage(null);
    const { data, error } = await createClient()
      .from("drafts")
      .update({ approved_by: lawyerId, approved_at: new Date().toISOString() })
      .eq("id", draft.id)
      .select("id");
    setBusy(null);
    if (error || !data?.length) return setMessage({ tone: "red", text: error?.message ?? "Could not approve." });
    setMessage({ tone: "blue", text: "Approved." });
    router.refresh();
  }

  return (
    <Card className="mt-4 border-sky-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Case brief (draft)</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            A formal draft built from the confirmed facts, each tagged with its source. The provisions come from the app&apos;s
            reference table, not from the AI. Read it against the FIR, edit it, then approve it.
          </p>
        </div>
        {draft && (
          <div className="flex flex-wrap gap-2">
            <Badge tone={draft.source === "ai_assisted" ? "blue" : "neutral"}>
              {draft.source === "ai_assisted" ? "Template + checked AI paragraph" : "Template only"}
            </Badge>
            {approved ? <Badge tone="green">Approved {formatDateTime(draft.approved_at!)}</Badge> : <Badge tone="amber">Not approved</Badge>}
          </div>
        )}
      </div>

      {!draft ? (
        <div className="mt-4">
          <Button onClick={generate} disabled={busy !== null}>
            {busy === "generate" ? "Preparing the brief…" : "Generate case brief"}
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {draft.grounding && <p className="text-xs text-muted">{draft.grounding}</p>}
          <label className="sr-only" htmlFor="brief-text">Case brief text</label>
          <textarea
            id="brief-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={24}
            className="w-full rounded-lg border border-line bg-white p-3 font-mono text-sm leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={saved || busy !== null} variant="secondary">
              {busy === "save" ? "Saving…" : "Save changes"}
            </Button>
            <Button onClick={approve} disabled={!saved || approved || busy !== null}>
              {busy === "approve" ? "Approving…" : approved ? "Approved" : "Approve"}
            </Button>
            <Button onClick={generate} disabled={busy !== null} variant="ghost">
              {busy === "generate" ? "Preparing…" : "Generate a new version"}
            </Button>
            <button
              type="button"
              className="text-sm text-brand underline"
              onClick={() => navigator.clipboard.writeText(text)}
            >
              Copy text
            </button>
          </div>
          {!saved && <p className="text-xs text-muted">You have unsaved changes. Save before approving.</p>}
          <p className="text-xs text-muted">Draft for a lawyer&apos;s review. Not for filing. It does not decide guilt or predict any outcome.</p>
        </div>
      )}
      {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
    </Card>
  );
}
