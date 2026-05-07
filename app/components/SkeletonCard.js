export default function SkeletonCard() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading conversion result"
      className="w-full max-w-2xl animate-pulse rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      <div className="flex gap-4">
        <div className="h-24 w-40 shrink-0 rounded-lg bg-zinc-200 dark:bg-zinc-700" />
        <div className="flex flex-1 flex-col gap-3 py-1">
          <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className="mt-auto flex gap-2">
            <div className="h-8 w-24 rounded-full bg-zinc-200 dark:bg-zinc-700" />
            <div className="h-8 w-24 rounded-full bg-zinc-200 dark:bg-zinc-700" />
          </div>
        </div>
      </div>
    </div>
  );
}
