/** Two halves of a capsule; the seam leans the way Arabic reads. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <g transform="rotate(-38 16 16)">
        <path d="M16 9.5h6.5a6.5 6.5 0 0 1 0 13H16z" fill="#fff" />
        <path d="M16 9.5H9.5a6.5 6.5 0 0 0 0 13H16z" fill="var(--color-now)" />
      </g>
    </svg>
  );
}
