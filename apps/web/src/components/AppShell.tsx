import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CircleUser,
  ExternalLink,
  History,
  KeyRound,
  LogOut,
  Menu,
  Scissors,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useNavigate } from "react-router";
import { api } from "../lib/api";
import { ROLE } from "../lib/labels";
import { useUser } from "../lib/session";
import { toast } from "../lib/toast";
import { Logo } from "./Logo";
import { Toaster } from "./Toaster";

const OWN_LINKS = [
  { to: "/painel", label: "Agenda", icon: CalendarDays },
  { to: "/painel/historico", label: "Histórico", icon: History },
];
const OWNER_LINKS = [
  { to: "/painel/servicos", label: "Serviços", icon: Scissors },
  { to: "/painel/equipe", label: "Equipe", icon: Users },
  { to: "/painel/usuarios", label: "Usuários", icon: KeyRound },
  { to: "/painel/configuracoes", label: "Configurações", icon: Settings },
];
const ACCOUNT_LINK = { to: "/painel/conta", label: "Minha conta", icon: CircleUser };

const itemClass =
  "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left transition-colors hover:bg-white/10";

export function AppShell() {
  const user = useUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const signOut = useSignOut();
  const links = [...OWN_LINKS, ...(user.role === "OWNER" ? OWNER_LINKS : []), ACCOUNT_LINK];
  const MenuIcon = menuOpen ? X : Menu;

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-bottle focus:px-4 focus:py-2 focus:text-white"
      >
        Pular para o conteúdo
      </a>
      <header className="bg-ink text-tile [--focus:var(--color-tile)] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:p-3">
        <div className="flex items-center justify-between pr-2 pl-4 lg:px-3 lg:py-3">
          <Link
            to="/painel"
            className="flex min-h-14 items-center gap-3 font-bold text-white font-stretch-expanded lg:min-h-11"
          >
            <Logo className="size-7 text-tile" />
            AgendaCerta
          </Link>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="menu"
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold lg:hidden"
          >
            <MenuIcon className="size-5" aria-hidden="true" />
            Menu
          </button>
        </div>
        <div
          id="menu"
          className={`${menuOpen ? "flex" : "hidden"} flex-1 flex-col gap-1 border-t border-white/15 p-2 lg:flex lg:border-0 lg:p-0 lg:pt-4`}
        >
          <nav aria-label="Principal" className="grid gap-1">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/painel"}
                onClick={() => setMenuOpen(false)}
                className={`${itemClass} aria-[current=page]:bg-white/15 aria-[current=page]:font-semibold aria-[current=page]:text-white`}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 grid gap-1 border-t border-white/15 pt-3 lg:mt-auto">
            <p className="px-3 pb-1">
              <span className="block font-semibold text-white">{user.name}</span>
              <span className="text-sm">{ROLE[user.role]}</span>
            </p>
            <a href="/" target="_blank" rel="noreferrer" className={itemClass}>
              <ExternalLink className="size-5" aria-hidden="true" />
              Página pública
            </a>
            <button type="button" onClick={() => void signOut()} className={itemClass}>
              <LogOut className="size-5" aria-hidden="true" />
              Sair
            </button>
          </div>
        </div>
      </header>
      <main id="conteudo" className="min-w-0 px-4 py-6 sm:px-6 lg:px-8">
        {user.isDemo && (
          <p className="mb-5 rounded-md bg-tile px-3 py-1.5 text-sm">
            <strong>Demonstração.</strong> Dados fictícios. Qualquer visitante pode mexer aqui.
          </p>
        )}
        <Outlet />
      </main>
      <Toaster />
      <ScrollRestoration />
    </div>
  );
}

function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      toast("Não deu para sair. Confira sua internet e tente de novo.", { failed: true });
      return;
    }
    await navigate("/entrar");
    // Nada do que esta pessoa viu pode sobrar para a próxima.
    queryClient.clear();
  };
}
