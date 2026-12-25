"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="section-shell min-h-[60svh] py-20">
      <p className="eyebrow">SOMETHING WENT WRONG</p>
      <h1 className="mt-3 text-4xl font-semibold">We couldn&apos;t load this page</h1>
      <p className="mt-3 max-w-xl text-[var(--muted)]">
        It&apos;s on our side, not yours. Try again, and if it keeps happening contact us
        with the reference below.
      </p>
      {error.digest && (
        <p className="mt-3 text-sm text-[var(--muted)]">Reference: {error.digest}</p>
      )}
      <button type="button" className="button button-primary mt-7" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
