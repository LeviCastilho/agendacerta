/** Marca do AgendaCerta: um pente em que um dente marca o ponto certo da régua. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="currentColor" d="M2 3h20v4H2zM2 7h3v7H2zm5.7 0h3v7h-3zM19 7h3v7h-3z" />
      <path fill="var(--color-mark-bright)" d="M13.3 7h3v14h-3z" />
    </svg>
  );
}

/** Um dente a cada 5 minutos: dá para comparar a duração dos serviços de relance. */
export function Comb({ minutes, className = "" }: { minutes: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`comb block max-w-full min-w-0 ${className}`}
      style={{ "--teeth": Math.max(1, Math.round(minutes / 5)) } as React.CSSProperties}
    />
  );
}
