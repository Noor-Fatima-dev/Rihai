import { CHANNEL_LABEL, LANGUAGE_LABEL, type ContactRow } from "@/lib/cases.ts";
import { formatPhone } from "@/lib/phone.ts";
import { Card, LinkButton } from "@/app/components/ui";

/** The family's contact details, shown to the lawyer who took the case. */
export default function ContactCard({ contact }: { contact: ContactRow }) {
  return (
    <Card>
      <h2 className="font-semibold">Contact the family</h2>
      <p className="mt-2 font-medium" dir="auto">
        {contact.contact_name}
        {contact.relationship && <span className="font-normal text-muted"> · {contact.relationship}</span>}
      </p>
      <p className="text-lg font-semibold">{formatPhone(contact.phone)}</p>
      <p className="mt-1 text-sm text-muted">
        Prefers: {CHANNEL_LABEL[contact.preferred_channel]}
        {contact.contact_language && ` · ${LANGUAGE_LABEL[contact.contact_language]}`}
        {contact.best_time && ` · ${contact.best_time}`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <LinkButton href={`tel:+${contact.phone}`} variant="secondary">Call</LinkButton>
        <LinkButton href={`https://wa.me/${contact.phone}`} variant="secondary" target="_blank" rel="noreferrer">
          WhatsApp
        </LinkButton>
      </div>
    </Card>
  );
}
