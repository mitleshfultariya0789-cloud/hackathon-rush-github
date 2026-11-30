"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const handleHardReset = () => {
    try {
      window.localStorage.removeItem("codesprint-hackathon-rush-v1");
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    reset();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <section className="card w-full max-w-md space-y-4 border-card-border">
        <p className="label text-accent-red">RUNTIME INTERRUPT</p>
        <h1 className="font-mono text-xl font-bold tracking-tight">
          Something unexpected happened
        </h1>
        <p className="text-sm text-zinc-400">
          Your sprint encountered an unexpected UI error. Retry rendering this step or reset saved
          local session state if your browser storage became stale.
        </p>
        {error.digest && (
          <p className="rounded border border-card-border bg-black/40 px-3 py-2 font-mono text-xs text-zinc-400">
            Reference: {error.digest}
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <button type="button" onClick={reset} className="btn-primary">
            Retry View
          </button>
          <button type="button" onClick={handleHardReset} className="btn-secondary">
            Reset Local Save &amp; Retry
          </button>
        </div>
      </section>
    </main>
  );
}
