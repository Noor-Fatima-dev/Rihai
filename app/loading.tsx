import { Page } from "@/app/components/ui";

/** Shown while a page's data loads: grey blocks in the shape of the page, instead of blank space. */
export default function Loading() {
  return (
    <Page>
      <div className="animate-pulse" role="status" aria-label="Loading">
        <div className="h-8 w-2/3 rounded bg-stone-200" />
        <div className="mt-3 h-4 w-1/2 rounded bg-stone-200" />
        <div className="mt-6 h-32 rounded-xl bg-stone-200/70" />
        <div className="mt-4 h-24 rounded-xl bg-stone-200/70" />
        <div className="mt-4 h-24 rounded-xl bg-stone-200/70" />
      </div>
    </Page>
  );
}
