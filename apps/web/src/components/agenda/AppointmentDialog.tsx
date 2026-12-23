import type {
  AppointmentDetail,
  AppointmentStatus,
  BookingOptions,
} from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, fieldErrors } from "../../lib/api";
import {
  addDays,
  formatDuration,
  formatMoment,
  formatMoney,
  formatPhone,
  timeOf,
  toLocal,
} from "../../lib/format";
import { useSave } from "../../lib/use-save";
import { ConfirmDialog, Dialog } from "../Dialog";
import { HistoryList } from "../HistoryList";
import { SlotPicker } from "../SlotPicker";
import { StatusBadge } from "../StatusBadge";
import { Button, ErrorState, FormError, Loading, SelectField } from "../ui";

export function AppointmentDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const { data, error, refetch } = useQuery({
    queryKey: ["appointment", id],
    queryFn: () => api<AppointmentDetail>(`/appointments/${id}`),
  });

  const change = useSave({
    send: (status: AppointmentStatus) =>
      api(`/appointments/${id}/status`, { method: "PUT", body: { status } }),
    done: "Agendamento atualizado",
    onDone: () => setMode("view"),
  });

  if (!data) {
    return (
      <Dialog title="Agendamento" onClose={onClose}>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <Loading />}
      </Dialog>
    );
  }

  const when = formatMoment(data.date, timeOf(data.startMinute));
  if (mode === "cancel") {
    return (
      <ConfirmDialog
        title="Cancelar este agendamento?"
        confirmLabel="Cancelar agendamento"
        onConfirm={() => change.mutate("CANCELED")}
        onClose={() => setMode("view")}
        busy={change.isPending}
        error={change.error}
      >
        {data.service.name} de {data.customerName}, {when}. O horário fica livre na hora, e um
        agendamento cancelado não volta: se precisar, marque outro. O sistema não avisa o cliente.
      </ConfirmDialog>
    );
  }
  if (mode === "reschedule") {
    return (
      <Dialog title="Remarcar" onClose={onClose}>
        <Reschedule appointment={data} onDone={() => setMode("view")} />
      </Dialog>
    );
  }

  const open = data.status === "SCHEDULED" || data.status === "CONFIRMED";
  const now = toLocal(new Date());
  const started = `${data.date} ${timeOf(data.startMinute)}` <= `${now.date} ${now.time}`;

  return (
    <Dialog title={data.customerName} onClose={onClose}>
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={data.status} />
          <span className="font-bold tracking-wider font-stretch-expanded">{data.code}</span>
        </div>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
          <Row label="Quando">
            <span className="block first-letter:uppercase">{when}</span>
          </Row>
          <Row label="Serviço">
            {data.service.name}, {formatDuration(data.endMinute - data.startMinute)},{" "}
            {formatMoney(data.priceCents)}
          </Row>
          <Row label="Com">{data.professional.name}</Row>
          <Row label="WhatsApp">
            {data.customerPhone ? (
              <a
                href={`https://wa.me/${data.customerPhone}`}
                target="_blank"
                rel="noreferrer"
                className="text-bottle underline underline-offset-4"
              >
                {formatPhone(data.customerPhone)}
              </a>
            ) : (
              "Não informado"
            )}
          </Row>
          {data.note && <Row label="Observação">{data.note}</Row>}
        </dl>

        <FormError error={change.error} />
        {data.status === "CANCELED" ? (
          <p className="text-soft">O horário já foi liberado. Para atender, marque um novo.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {actionsFor(data.status, started).map(([status, label, next]) => (
              <Button
                key={status}
                look={next ? "primary" : "secondary"}
                disabled={change.isPending}
                onClick={() => change.mutate(status)}
              >
                {label}
              </Button>
            ))}
            {open && (
              <>
                <Button look="secondary" onClick={() => setMode("reschedule")}>
                  Remarcar
                </Button>
                <Button
                  look="secondary"
                  className="text-mark"
                  onClick={() => {
                    change.reset();
                    setMode("cancel");
                  }}
                >
                  Cancelar
                </Button>
              </>
            )}
          </div>
        )}

        <section>
          <h3 className="mb-3 text-base">Histórico</h3>
          <HistoryList entries={data.history} />
        </section>
      </div>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="-mb-3 text-soft sm:mb-0">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

type Action = [status: AppointmentStatus, label: string, isNextStep?: true];

/** O próximo passo natural ganha destaque. A API confere todas as mudanças. */
function actionsFor(status: AppointmentStatus, started: boolean): Action[] {
  const finish: Action[] = [
    ["DONE", "Concluir", true],
    ["NO_SHOW", "Cliente faltou"],
  ];
  switch (status) {
    case "SCHEDULED":
      return started ? finish : [["CONFIRMED", "Confirmar", true]];
    case "CONFIRMED":
      return started ? finish : [["SCHEDULED", "Voltar para agendado"]];
    case "DONE":
      return [
        ["CONFIRMED", "Reabrir"],
        ["NO_SHOW", "Cliente faltou"],
      ];
    case "NO_SHOW":
      return [
        ["CONFIRMED", "Reabrir"],
        ["DONE", "Concluir"],
      ];
    case "CANCELED":
      return [];
  }
}

function Reschedule({
  appointment,
  onDone,
}: {
  appointment: AppointmentDetail;
  onDone: () => void;
}) {
  const [professionalId, setProfessionalId] = useState(appointment.professional.id);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const options = useQuery({
    queryKey: ["options"],
    queryFn: () => api<BookingOptions>("/options"),
  });
  const save = useSave({
    send: () =>
      api(`/appointments/${appointment.id}/schedule`, {
        method: "PUT",
        body: { professionalId, startsAt },
      }),
    done: "Agendamento remarcado",
    onDone,
  });

  if (options.error) {
    return <ErrorState error={options.error} onRetry={() => void options.refetch()} />;
  }
  if (!options.data) return <Loading />;

  const able = options.data.professionals.filter(({ serviceIds }) =>
    serviceIds.includes(appointment.service.id),
  );
  const today = toLocal(new Date()).date;
  const target = startsAt && toLocal(startsAt);

  return (
    <div className="grid gap-6">
      <p className="text-soft">
        Está marcado para {formatMoment(appointment.date, timeOf(appointment.startMinute))}, com{" "}
        {appointment.professional.name}. Ao remarcar, volta para agendado até o cliente confirmar.
      </p>
      <SelectField
        label="Profissional"
        value={professionalId}
        onChange={(event) => {
          setProfessionalId(Number(event.target.value));
          setStartsAt(null);
        }}
        error={fieldErrors(save.error).professionalId}
      >
        {able.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <SlotPicker
        path={`/availability?serviceId=${appointment.service.id}&professionalId=${professionalId}&appointmentId=${appointment.id}`}
        today={today}
        lastDate={addDays(today, 365)}
        selected={startsAt}
        onSelect={setStartsAt}
      />
      <FormError error={save.error} />
      <div className="flex flex-wrap justify-end gap-3">
        <Button look="secondary" onClick={onDone}>
          Voltar
        </Button>
        <Button disabled={!target} busy={save.isPending} onClick={() => save.mutate()}>
          {target ? `Remarcar para ${formatMoment(target.date, target.time)}` : "Escolha o horário"}
        </Button>
      </div>
    </div>
  );
}
