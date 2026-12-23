import type { ComponentType } from "react";
import { createBrowserRouter } from "react-router";
import { Loading } from "./components/ui";
import BookingPage from "./pages/BookingPage";
import ReceiptPage from "./pages/ReceiptPage";

/** Quem só quer marcar um horário não baixa o painel: cada tela dele vem à parte. */
const lazy = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});

const hydrateFallbackElement = <Loading blocks={1} className="m-6 h-40" />;

export const router = createBrowserRouter([
  { path: "/", element: <BookingPage /> },
  { path: "/agendamento/:token", element: <ReceiptPage /> },
  { path: "/entrar", hydrateFallbackElement, lazy: lazy(() => import("./pages/LoginPage")) },
  {
    path: "/painel",
    hydrateFallbackElement,
    lazy: async () => ({ Component: (await import("./components/Guards")).Protected }),
    children: [
      { index: true, lazy: lazy(() => import("./pages/AgendaPage")) },
      { path: "historico", lazy: lazy(() => import("./pages/HistoryPage")) },
      { path: "conta", lazy: lazy(() => import("./pages/AccountPage")) },
      {
        lazy: async () => ({ Component: (await import("./components/Guards")).OwnerOnly }),
        children: [
          { path: "servicos", lazy: lazy(() => import("./pages/ServicesPage")) },
          { path: "equipe", lazy: lazy(() => import("./pages/TeamPage")) },
          { path: "equipe/:id", lazy: lazy(() => import("./pages/ProfessionalPage")) },
          { path: "usuarios", lazy: lazy(() => import("./pages/UsersPage")) },
          { path: "configuracoes", lazy: lazy(() => import("./pages/SettingsPage")) },
        ],
      },
      { path: "*", lazy: lazy(() => import("./pages/NotFoundPage")) },
    ],
  },
  {
    path: "*",
    hydrateFallbackElement,
    lazy: lazy(() => import("./pages/PublicNotFoundPage")),
  },
]);
