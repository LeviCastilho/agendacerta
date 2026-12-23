import type { ApiErrorBody, SessionUser } from "@agendacerta/api/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { afterEach, vi } from "vitest";
import { sessionQuery } from "../src/lib/session";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Call = { method: string; path: string; body: unknown };
type Answer = unknown | ((call: Call) => unknown);

export const failure = (status: number, error: ApiErrorBody["error"]) =>
  Response.json({ error }, { status });

/** Responde às chamadas da API pela rota, sem o período, e guarda o que foi enviado. */
export function mockApi(answers: Record<string, Answer>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.replace("/api", "");
    const method = init.method ?? "GET";
    const call = { method, path, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);

    const key = `${method} ${path.split("?")[0]}`;
    if (!(key in answers)) throw new Error(`Chamada sem resposta no teste: ${key}`);
    const answer = answers[key];
    const result = typeof answer === "function" ? answer(call) : answer;
    return result instanceof Response ? result : Response.json(result ?? null);
  });
  return calls;
}

export const owner: SessionUser = {
  id: 1,
  name: "Dona Lia",
  email: "lia@teste.example",
  role: "OWNER",
  professionalId: null,
  isDemo: false,
};

export function open(routes: RouteObject[], path: string, user: SessionUser | null = null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(sessionQuery.queryKey, user);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

// O jsdom não desenha: abrir e fechar só muda o atributo, e a rolagem não existe.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};
Element.prototype.scrollIntoView ??= () => {};
window.scrollTo = () => {};
