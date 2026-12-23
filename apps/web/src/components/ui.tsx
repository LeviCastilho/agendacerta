import { CircleAlert, LoaderCircle } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { buttonClass, type ButtonStyle } from "../lib/button-class";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: ButtonStyle;
  busy?: boolean;
};

export function Button({ look, busy, className = "", children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      className={`${buttonClass(look)} ${className}`}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Botão só com ícone. O rótulo aparece para leitor de tela e ao passar o mouse. */
export function IconButton({
  label,
  children,
  ...props
}: { label: string; children: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className"
>) {
  return (
    <button
      type="button"
      {...props}
      aria-label={label}
      title={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-ink/8 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

type FieldProps = { label: string; hint?: ReactNode; error?: string };

type FieldControlProps = {
  id: string;
  className: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/** Liga rótulo, dica e erro ao campo, para leitor de tela anunciar tudo junto. */
function Field({
  label,
  hint,
  error,
  children,
}: FieldProps & { children: (props: FieldControlProps) => ReactElement }) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {children({
        id,
        className: "field-input",
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex gap-1.5 text-sm text-mark">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field {...{ label, hint, error }}>
      {(field) => <input type="text" {...props} {...field} />}
    </Field>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...props
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field {...{ label, hint, error }}>
      {(field) => <textarea rows={3} {...props} {...field} />}
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  error,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return <Field {...{ label, hint, error }}>{(field) => <select {...props} {...field} />}</Field>;
}

export function Checkbox({
  children,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" {...props} className="size-5 shrink-0 accent-bottle" />
      <span>{children}</span>
    </label>
  );
}

export function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-line bg-white p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-edge p-6">
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="max-w-prose text-soft">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-mark-tint p-5"
    >
      <CircleAlert className="size-6 shrink-0 text-mark" aria-hidden="true" />
      <p className="flex-1 basis-56">{error.message}</p>
      {onRetry && (
        <Button look="secondary" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

/** Erro geral de formulário. O foco vai para o primeiro campo errado, que pode estar fora da tela. */
export function FormError({ error }: { error: Error | null }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.closest("form")?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [error]);

  if (!error) return null;
  return (
    <p ref={ref} role="alert" className="flex gap-2 text-mark">
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      {error.message}
    </p>
  );
}

/** Blocos com a altura do conteúdo que vai chegar, para a tela não pular. */
export function Loading({
  blocks = 3,
  className = "h-20",
}: {
  blocks?: number;
  className?: string;
}) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">Carregando</span>
      {Array.from({ length: blocks }, (_, index) => (
        <div key={index} className={`animate-pulse rounded-lg bg-tile ${className}`} />
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <title>{`${title} | AgendaCerta`}</title>
      <div>
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        {children && <p className="mt-2 max-w-prose text-soft">{children}</p>}
      </div>
      {action}
    </header>
  );
}
