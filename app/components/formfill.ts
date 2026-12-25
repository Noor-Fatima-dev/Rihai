import type { VoiceKind } from "@/lib/voice.ts";

/** Put an answer into the form field it belongs to, as if the person had tapped or typed it. */
export function applyToForm(form: HTMLFormElement | null | undefined, name: string, kind: VoiceKind, value: string) {
  if (!form) return;
  if (kind === "tri" || kind === "choice") {
    form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)?.click();
    return;
  }
  const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) return;
  const unknownBox = form.querySelector<HTMLInputElement>(`input[name="${name}__dk"]`);
  if (value === "") {
    // "Don't know" for a date or a number is a checkbox.
    if (unknownBox && !unknownBox.checked) unknownBox.click();
    return;
  }
  if (unknownBox?.checked) unknownBox.click();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
