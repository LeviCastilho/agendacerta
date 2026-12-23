import type { BusinessInfo, Receipt } from "@agendacerta/api/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Comanda } from "../components/Comanda";
import { ConfirmDialog } from "../components/Dialog";
import { Comb } from "../components/Logo";
import { PublicFooter } from "../components/PublicFooter";
import { StatusBadge } from "../components/StatusBadge";
import { Button, ErrorState, Loading } from "../components/ui";
import { api, RequestError } from "../lib/api";
import { buttonClass } from "../lib/button-class";
import { formatDuration, formatMoment, formatMoney, toLocal } from "../lib/format";
import { infoQuery, receiptQuery } from "../lib/public-queries";
import { bookingLink } from "../lib/whatsapp";

const HEADLINE: Record<Receipt["status"], [title: string, text: string]> = {
  SCHEDULED: ["Horário marcado", "Mostre o código quando chegar."],
  CONFIRMED: ["Horário confirmado", "Mostre o código quando chegar."],
  DONE: ["Atendimento concluído", "Obrigado pela visita."],
  NO_SHOW: ["Horário perdido", "Este horário passou sem atendimento. Marque outro quando quiser."],
  CANCELED: ["Horário cancelado", "A vaga já voltou para a agenda."],
};

export default function ReceiptPage() {
  const token = useParams().token!;
  const info = useQuery(infoQuery);
  const receipt = useQuery(receiptQuery(token));
  const error = receipt.error ?? info.error;
  const notFound = error instanceof RequestError && error.status === 404;

  return (
    <div className="tile-wall flex min-h-dvh flex-col px-4 py-8 sm:py-12">
      <main className="mx-auto grid w-full max-w-lg gap-7">
        <p className="flex min-h-6 items-center gap-3 font-bold font-stretch-expanded">
          <Comb minutes={35} className="text-mark" />
          {info.data?.name}
        </p>
        {notFound ? (
          <>
            <title>Agendamento não encontrado</title>
            <div>
              <h1 className="text-3xl sm:text-4xl">Não achamos esse agendamento</h1>
              <p className="mt-3 text-lg text-soft">
                Confira se o link foi copiado inteiro. Se preferir, marque um horário novo.
              </p>
            </div>
            <Link to="/" className={`${buttonClass()} justify-self-start`}>
              Marcar horário
            </Link>
          </>
        ) : error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              void receipt.refetch();
              void info.refetch();
            }}
          />
        ) : receipt.data && info.data ? (
          <Details receipt={receipt.data} info={info.data} token={token} />
        ) : (
          <Loading blocks={2} className="h-48 bg-grout" />
        )}
      </main>
      {info.data && (
        <div className="mx-auto mt-auto w-full max-w-lg pt-12">
          <PublicFooter isDemo={info.data.isDemo} />
        </div>
      )}
    </div>
  );
}

function Details({
  receipt,
  info,
  token,
}: {
  receipt: Receipt;
  info: BusinessInfo;
  token: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api<Receipt>(`/public/appointments/${token}/cancel`, { method: "POST" }),
    onSuccess: (updated) => {
      queryClient.setQueryData(receiptQuery(token).queryKey, updated);
      setConfirming(false);
    },
  });

  const [title, text] = HEADLINE[receipt.status];
  const open = receipt.status === "SCHEDULED" || receipt.status === "CONFIRMED";
  const deadline = toLocal(receipt.cancelUntil);

  return (
    <>
      <title>{`${title} | ${info.name}`}</title>
      <div role="status">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-2 text-lg text-soft">{text}</p>
      </div>

      <div className="drop-shadow-[0_10px_14px_rgb(20_33_28/0.12)]">
        <Comanda
          title={
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <p>
                <span className="block text-soft">Código</span>
                <span className="text-4xl leading-none font-extrabold tracking-wider font-stretch-expanded">
                  {receipt.code}
                </span>
              </p>
              <StatusBadge status={receipt.status} />
            </div>
          }
          rows={[
            ["Quando", formatMoment(receipt.date, receipt.time)],
            ["Serviço", receipt.service],
            ["Com", receipt.professional],
            ["Duração", formatDuration(receipt.durationMinutes)],
            ["Valor", formatMoney(receipt.priceCents)],
            ["Nome", receipt.customerName],
          ]}
        />
      </div>

      {open ? (
        <>
          <div className="grid gap-3">
            <a
              href={bookingLink(receipt, info.whatsapp)}
              target="_blank"
              rel="noreferrer"
              className={`${buttonClass()} min-h-13 text-lg`}
            >
              <MessageCircle className="size-5" aria-hidden="true" />
              Avisar a barbearia no WhatsApp
            </a>
            <CopyLink />
            {info.whatsapp === "" && (
              <p className="text-soft">
                Nesta demonstração a barbearia não tem número: o WhatsApp abre com a mensagem pronta
                e você escolhe para quem mandar.
              </p>
            )}
          </div>
          <div className="border-t border-edge pt-6">
            <h2 className="text-lg">Precisa cancelar?</h2>
            {receipt.canCancel ? (
              <>
                <p className="mt-1.5 text-soft">
                  Dá para cancelar por aqui até {formatMoment(deadline.date, deadline.time)}.
                </p>
                <Button look="secondary" className="mt-4" onClick={() => setConfirming(true)}>
                  Cancelar horário
                </Button>
              </>
            ) : (
              <p className="mt-1.5 text-soft">
                O prazo para cancelar pelo link terminou. Fale com a barbearia pelo WhatsApp.
              </p>
            )}
          </div>
        </>
      ) : (
        <Link to="/" className={`${buttonClass()} justify-self-start`}>
          Marcar outro horário
        </Link>
      )}

      {confirming && (
        <ConfirmDialog
          title="Cancelar este horário?"
          confirmLabel="Cancelar horário"
          onConfirm={() => cancel.mutate()}
          onClose={() => setConfirming(false)}
          busy={cancel.isPending}
          error={cancel.error}
        >
          {receipt.service} com {receipt.professional}, {formatMoment(receipt.date, receipt.time)}.
          A vaga volta para a agenda na hora, e outra pessoa pode ficar com ela.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Este endereço é o único jeito de voltar aqui, então precisa ser fácil de guardar. */
function CopyLink() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  return (
    <div>
      <Button look="secondary" className="min-h-13 w-full" onClick={() => void copy()}>
        {state === "copied" ? (
          <Check className="size-5" aria-hidden="true" />
        ) : (
          <Link2 className="size-5" aria-hidden="true" />
        )}
        {state === "copied" ? "Link copiado" : "Copiar o link deste agendamento"}
      </Button>
      <p role="status" className="mt-2 text-soft">
        {state === "failed"
          ? "Não deu para copiar. Copie o endereço que aparece no navegador."
          : "Guarde o link: é por ele que você consulta ou cancela."}
      </p>
    </div>
  );
}
