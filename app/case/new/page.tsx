import { Page } from "@/app/components/ui";
import { Steps } from "@/app/components/Steps";
import { T } from "@/app/components/I18n";
import CaseForm from "./CaseForm";

export default function NewCasePage() {
  return (
    <Page>
      <Steps current="fir" />
      <h1 className="text-2xl font-bold">
        <T k="new.title" />
      </h1>
      <p className="mt-1 mb-6 text-muted">
        <T k="new.intro" />
      </p>
      <CaseForm aiOnFreeTier={process.env.GEMINI_PAID !== "true"} />
    </Page>
  );
}
