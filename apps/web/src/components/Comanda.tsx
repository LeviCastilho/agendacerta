import type { ReactNode } from "react";

/** A comanda da barbearia, com a borda de cima cortada em dentes de pente. */
export function Comanda({
  title,
  rows,
  children,
}: {
  title: ReactNode;
  /** Sem valor, fica a linha pontilhada, como na comanda de papel. */
  rows: [label: string, value: string | undefined][];
  children?: ReactNode;
}) {
  return (
    <div className="comb-edge bg-white px-5 pt-8 pb-5 sm:px-6">
      {title}
      <dl className="mt-4">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-6 border-t border-line py-2.5"
          >
            <dt className="text-soft">{label}</dt>
            {value ? (
              <dd className="text-right font-semibold text-balance">{value}</dd>
            ) : (
              <dd className="flex-1 border-b-2 border-dotted border-edge">
                <span className="sr-only">a escolher</span>
              </dd>
            )}
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}
