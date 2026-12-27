/** The mark: a play sign with a cut through it. Same drawing as public/logo.svg and favicon.svg. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="var(--color-accent)" />
      <path d="M12 8v32l10-5.7V13.7zM26.5 16.3v15.4L40 24z" fill="var(--color-accent-ink)" />
    </svg>
  )
}
