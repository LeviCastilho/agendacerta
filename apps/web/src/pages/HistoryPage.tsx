import type { HistoryPage as Page } from "@agendacerta/api/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AppointmentDialog } from "../components/agenda/AppointmentDialog";
import { HistoryList } from "../components/HistoryList";
import { Button, EmptyState, ErrorState, Loading, PageHeader } from "../components/ui";
import { api } from "../lib/api";

export default function HistoryPage() {
  const [openId, setOpenId] = useState<number | null>(null);
  const history = useInfiniteQuery({
    queryKey: ["history"],
    queryFn: ({ pageParam }) => api<Page>(`/history${pageParam ? `?before=${pageParam}` : ""}`),
    initialPageParam: null as number | null,
    getNextPageParam: ({ nextBefore }) => nextBefore,
  });
  const entries = history.data?.pages.flatMap(({ items }) => items) ?? [];

  return (
    <>
      <PageHeader title="Histórico">
        Quem marcou, confirmou, remarcou ou cancelou cada horário, do mais recente para o mais
        antigo.
      </PageHeader>
      <div className="grid max-w-3xl gap-5">
        {history.isPending && <Loading blocks={8} className="h-16" />}
        {history.error && (
          <ErrorState error={history.error} onRetry={() => void history.refetch()} />
        )}
        {history.data && entries.length === 0 && (
          <EmptyState title="Nada aconteceu ainda">
            Assim que alguém marcar um horário, ele aparece aqui.
          </EmptyState>
        )}
        {entries.length > 0 && <HistoryList entries={entries} onOpen={setOpenId} />}
        {history.hasNextPage && (
          <Button
            look="secondary"
            className="justify-self-start"
            busy={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            Mostrar mais antigos
          </Button>
        )}
      </div>
      {openId !== null && <AppointmentDialog id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
