import type { SessionUser } from "@agendacerta/api/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useLocation } from "react-router";
import { Logo } from "../components/Logo";
import { Button, FormError, TextField } from "../components/ui";
import { api, fieldErrors } from "../lib/api";
import { sessionQuery } from "../lib/session";
import { onSubmit } from "../lib/submit";

export default function LoginPage() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/painel";

  const signIn = useMutation({
    mutationFn: (form: FormData) =>
      api<SessionUser>("/auth/login", { method: "POST", body: Object.fromEntries(form) }),
    onSuccess: (user) => queryClient.setQueryData(sessionQuery.queryKey, user),
  });

  if (session.data) return <Navigate to={from} replace />;

  const errors = fieldErrors(signIn.error);
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <title>Entrar | AgendaCerta</title>
      <DayDrawing />
      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-3 text-xl font-bold font-stretch-expanded">
          <Logo className="size-9" />
          AgendaCerta
        </p>
        <h1 className="mt-10 text-3xl sm:text-4xl">Cada horário com um dono só</h1>
        <p className="mt-3 text-lg text-soft">Entre para ver a agenda e cuidar dos horários.</p>
        <form onSubmit={onSubmit(signIn.mutate)} className="mt-8 grid gap-5" noValidate>
          <TextField
            label="E-mail"
            name="email"
            type="email"
            autoComplete="username"
            error={errors.email}
          />
          <TextField
            label="Senha"
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password}
          />
          <FormError error={signIn.error} />
          <Button type="submit" busy={signIn.isPending}>
            Entrar
          </Button>
        </form>
        <p className="mt-8 border-t border-line pt-5 text-sm text-soft">
          Projeto de demonstração. As contas de teste estão no README do repositório.{" "}
          <Link to="/" className="underline underline-offset-4 hover:text-ink">
            Ir para a página de agendamento
          </Link>
        </p>
      </main>
    </div>
  );
}

/** Um dia de agenda em desenho: a régua das horas e os horários encaixados sem sobrepor. */
function DayDrawing() {
  const lanes = [
    [
      [20, 80],
      [120, 60],
      [190, 110],
      [400, 80],
      [500, 60],
    ],
    [
      [60, 110],
      [190, 60],
      [270, 150],
      [440, 60],
    ],
    [
      [100, 60],
      [180, 150],
      [350, 60],
      [420, 110],
    ],
  ];
  return (
    <div className="hidden items-center justify-center bg-ink p-14 lg:flex" aria-hidden="true">
      <svg viewBox="0 0 440 600" className="max-h-full w-full max-w-lg">
        <path
          stroke="var(--color-tile)"
          strokeWidth="2"
          d={`M40 0v600 ${Array.from({ length: 41 }, (_, i) => `M40 ${i * 15}h${i % 4 === 0 ? -28 : i % 2 === 0 ? -16 : -9}`).join("")}`}
        />
        {lanes.map((blocks, lane) =>
          blocks.map(([top, height]) => (
            <rect
              key={`${lane}-${top}`}
              x={60 + lane * 128}
              y={top}
              width="116"
              height={height}
              rx="6"
              fill={lane === 1 && top === 270 ? "var(--color-ok-tint)" : "var(--color-soft)"}
            />
          )),
        )}
        <path stroke="var(--color-mark-bright)" strokeWidth="3" d="M12 330h428" />
      </svg>
    </div>
  );
}
