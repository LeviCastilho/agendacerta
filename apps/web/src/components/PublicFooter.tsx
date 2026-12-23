import { Link } from "react-router";

export function PublicFooter({ isDemo }: { isDemo: boolean }) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-soft">
      <p>
        {isDemo
          ? "Barbearia fictícia: esta página demonstra o sistema AgendaCerta."
          : "Agendamento por AgendaCerta."}
      </p>
      <Link to="/entrar" className="py-1.5 underline underline-offset-4 hover:text-ink">
        Área da equipe
      </Link>
    </footer>
  );
}
