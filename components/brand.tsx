/** Two sync pulses on a strip: the pop, and the point where sound and picture meet again. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 12h5M10.5 12h3M18 12h5" stroke="currentColor" strokeWidth="2" />
      <path d="M8.25 4v16" stroke="currentColor" strokeWidth="3.2" />
      <path d="M15.75 4v16" stroke="var(--signal)" strokeWidth="3.2" />
    </svg>
  );
}
