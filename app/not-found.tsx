import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <section className="card w-full max-w-md space-y-4 text-center">
        <p className="label text-accent-amber">STATUS 404 // ROUTE NOT FOUND</p>
        <h1 className="font-mono text-3xl font-bold tracking-tight">Off the Sprint Track</h1>
        <p className="text-sm text-zinc-400">
          This route does not exist inside CodeSprint. Head back to the hackathon lobby to resume
          or start a new run.
        </p>
        <div className="pt-2">
          <Link href="/" className="btn-primary inline-block">
            Back to CodeSprint
          </Link>
        </div>
      </section>
    </main>
  );
}
