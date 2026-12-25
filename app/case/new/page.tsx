import { Page, Steps } from "@/app/components/ui";
import CaseForm from "./CaseForm";

export default function NewCasePage() {
  return (
    <Page>
      <Steps current="FIR" />
      <h1 className="text-2xl font-bold">Start with the FIR</h1>
      <p className="mt-1 mb-6 text-muted">
        A photo of the FIR is enough to begin. You will check everything we read before it is saved.
      </p>
      <CaseForm aiOnFreeTier={process.env.GEMINI_PAID !== "true"} />
    </Page>
  );
}
