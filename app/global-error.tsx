"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const handleReload = () => {
    try {
      window.localStorage.removeItem("codesprint-hackathon-rush-v1");
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    window.location.assign("/");
  };

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-black p-6 font-sans text-zinc-100 antialiased">
        <main className="w-full max-w-md space-y-4 rounded-lg border border-zinc-800 bg-zinc-950 p-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-red-400">
            CRITICAL APPLICATION FAULT
          </p>
          <h1 className="font-mono text-xl font-bold">Unable to render CodeSprint</h1>
          <p className="text-sm text-zinc-400">
            A top-level rendering error occurred. You can retry or reload a clean session.
          </p>
          {error.digest && (
            <p className="rounded border border-zinc-800 bg-black px-3 py-2 font-mono text-xs text-zinc-400">
              Reference: {error.digest}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-zinc-200"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={handleReload}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 hover:bg-zinc-800"
            >
              Return Home
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
