/** A heart drawn in one line, with the clinic's cross inside it. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M20 35.2 6.9 22.3a8.9 8.9 0 0 1 0-12.7 9.1 9.1 0 0 1 12.8 0l.3.3.3-.3a9.1 9.1 0 0 1 12.8 0 8.9 8.9 0 0 1 0 12.7z" stroke="var(--color-brand)" strokeWidth="3" />
      <path d="M20 14.6v9.6M15.2 19.4h9.6" stroke="var(--color-done)" strokeWidth="3.4" />
    </svg>
  );
}
