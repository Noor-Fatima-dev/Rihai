export default function Loader({ label = "Loading…", fullPage = false }: { label?: string; fullPage?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-1 flex-col items-center justify-center gap-4 px-4 ${fullPage ? "min-h-[65vh]" : "min-h-[42vh] py-12"}`}
    >
      <div className="relative flex h-14 w-14 items-center justify-center">
        <span
          aria-hidden
          className="h-14 w-14 animate-spin rounded-full border-[3.5px] border-[#0f3529]/15 border-t-[#0f3529] border-r-[#d4ae48]"
        />
        <span aria-hidden className="absolute h-2.5 w-2.5 rounded-full bg-[#d4ae48]" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-base font-bold tracking-tight text-[#0f3529]">Rihai</span>
        <span lang="ur" className="text-sm font-medium text-muted">رہائی</span>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
